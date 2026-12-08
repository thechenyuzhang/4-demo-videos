package dev.lumen.rag;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.vectorstore.AbstractVectorStoreBuilder;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.filter.Filter;
import org.springframework.ai.vectorstore.observation.AbstractObservationVectorStore;
import org.springframework.ai.vectorstore.observation.VectorStoreObservationContext;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * An embedded Spring AI {@code VectorStore}: chunks live in memory, are embedded in
 * batches (one Ollama call per batch), searched by cosine similarity with metadata
 * filter expressions, and persisted to a compact JSON file — no external database.
 * It also exposes per-paper helpers for the reader and the knowledge graph.
 */
public class ChunkStore extends AbstractObservationVectorStore {

	private static final Logger log = LoggerFactory.getLogger(ChunkStore.class);

	private static final int EMBED_BATCH = 16;

	/** A stored chunk: text, metadata and its embedding. */
	public record Chunk(String id, String text, Map<String, Object> metadata, float[] embedding) {

		public String paperId() {
			return String.valueOf(metadata.get("paperId"));
		}

		public int page() {
			return metadata.get("page") instanceof Number n ? n.intValue() : 1;
		}

		public int index() {
			return metadata.get("chunkIndex") instanceof Number n ? n.intValue() : 0;
		}

	}

	private static final TypeReference<List<Chunk>> TYPE = new TypeReference<>() {
	};

	private final JsonMapper mapper = JsonMapper.builder().build();

	private final Map<String, Chunk> store = new ConcurrentHashMap<>();

	public ChunkStore(EmbeddingModel embeddingModel) {
		super(new Builder(embeddingModel));
	}

	static final class Builder extends AbstractVectorStoreBuilder<Builder> {

		Builder(EmbeddingModel embeddingModel) {
			super(embeddingModel);
		}

		@Override
		public ChunkStore build() {
			return new ChunkStore(this.embeddingModel);
		}

	}

	@Override
	public void doAdd(List<Document> documents) {
		Objects.requireNonNull(documents, "documents");
		for (int i = 0; i < documents.size(); i += EMBED_BATCH) {
			List<Document> batch = documents.subList(i, Math.min(documents.size(), i + EMBED_BATCH));
			List<float[]> vectors = this.embeddingModel
				.embed(batch.stream().map(d -> Objects.requireNonNullElse(d.getText(), "")).toList());
			for (int j = 0; j < batch.size(); j++) {
				Document d = batch.get(j);
				store.put(d.getId(), new Chunk(d.getId(), Objects.requireNonNullElse(d.getText(), ""),
						new HashMap<>(d.getMetadata()), vectors.get(j)));
			}
		}
	}

	@Override
	public void doDelete(List<String> idList) {
		idList.forEach(store::remove);
	}

	@Override
	protected void doDelete(Filter.Expression filterExpression) {
		store.values().removeIf(c -> matches(filterExpression, c.metadata()));
	}

	@Override
	public List<Document> doSimilaritySearch(SearchRequest request) {
		float[] query = this.embeddingModel.embed(request.getQuery());
		Filter.Expression filter = request.getFilterExpression();
		return store.values()
			.stream()
			.filter(c -> filter == null || matches(filter, c.metadata()))
			.map(c -> Map.entry(c, cosine(query, c.embedding())))
			.filter(e -> e.getValue() >= request.getSimilarityThreshold())
			.sorted(Map.Entry.<Chunk, Double>comparingByValue().reversed())
			.limit(request.getTopK())
			.map(e -> Document.builder()
				.id(e.getKey().id())
				.text(e.getKey().text())
				.metadata(e.getKey().metadata())
				.score(e.getValue())
				.build())
			.toList();
	}

	@Override
	public VectorStoreObservationContext.Builder createObservationContextBuilder(String operationName) {
		return VectorStoreObservationContext.builder("lumen-embedded", operationName)
			.collectionName("paper-chunks")
			.similarityMetric("cosine");
	}

	// ---------------------------------------------------------------- per-paper helpers

	/** Chunks of one paper, in reading order. */
	public List<Chunk> chunksOf(String paperId) {
		return store.values()
			.stream()
			.filter(c -> paperId.equals(c.paperId()))
			.sorted(Comparator.comparingInt(Chunk::index))
			.toList();
	}

	public Optional<Chunk> chunk(String id) {
		return Optional.ofNullable(store.get(id));
	}

	public int size() {
		return store.size();
	}

	public void deletePaper(String paperId) {
		store.values().removeIf(c -> paperId.equals(c.paperId()));
	}

	public void clear() {
		store.clear();
	}

	/** Mean embedding of a paper's chunks (null when it has none). */
	public float @Nullable [] centroid(String paperId) {
		List<Chunk> chunks = chunksOf(paperId);
		if (chunks.isEmpty()) {
			return null;
		}
		float[] sum = new float[chunks.get(0).embedding().length];
		for (Chunk c : chunks) {
			for (int i = 0; i < sum.length; i++) {
				sum[i] += c.embedding()[i];
			}
		}
		for (int i = 0; i < sum.length; i++) {
			sum[i] /= chunks.size();
		}
		return sum;
	}

	public static double cosine(float[] a, float[] b) {
		double dot = 0;
		double na = 0;
		double nb = 0;
		for (int i = 0; i < Math.min(a.length, b.length); i++) {
			dot += a[i] * b[i];
			na += a[i] * a[i];
			nb += b[i] * b[i];
		}
		return (na == 0 || nb == 0) ? 0 : dot / (Math.sqrt(na) * Math.sqrt(nb));
	}

	// ---------------------------------------------------------------- persistence

	public synchronized void persist(Path file) {
		try {
			Files.createDirectories(file.getParent());
			Path tmp = file.resolveSibling(file.getFileName() + ".tmp");
			List<Chunk> all = new ArrayList<>(store.values());
			all.sort(Comparator.comparing(Chunk::id));
			mapper.writeValue(tmp.toFile(), all);
			Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
		}
		catch (IOException ex) {
			throw new IllegalStateException("Failed to persist vector store", ex);
		}
	}

	public synchronized void restore(Path file) {
		store.clear();
		if (!Files.exists(file)) {
			return;
		}
		List<Chunk> loaded = mapper.readValue(file.toFile(), TYPE);
		loaded.forEach(c -> store.put(c.id(), c));
		log.info("Loaded {} chunks from {}", loaded.size(), file);
	}

	// ---------------------------------------------------------------- filter evaluation

	static boolean matches(Filter.Expression e, Map<String, Object> md) {
		return switch (e.type()) {
			case AND -> matches(asExpr(e.left()), md) && matches(asExpr(e.right()), md);
			case OR -> matches(asExpr(e.left()), md) || matches(asExpr(e.right()), md);
			case NOT -> !matches(asExpr(e.left()), md);
			case EQ -> Objects.equals(str(md.get(key(e))), str(value(e)));
			case NE -> !Objects.equals(str(md.get(key(e))), str(value(e)));
			case IN -> value(e) instanceof Collection<?> c && c.stream().anyMatch(v -> Objects.equals(str(v), str(md.get(key(e)))));
			case NIN -> !(value(e) instanceof Collection<?> c && c.stream().anyMatch(v -> Objects.equals(str(v), str(md.get(key(e))))));
			case ISNULL -> md.get(key(e)) == null;
			case ISNOTNULL -> md.get(key(e)) != null;
			case GT, GTE, LT, LTE -> compare(e, md);
		};
	}

	private static boolean compare(Filter.Expression e, Map<String, Object> md) {
		if (!(md.get(key(e)) instanceof Number a) || !(value(e) instanceof Number b)) {
			return false;
		}
		int c = Double.compare(a.doubleValue(), b.doubleValue());
		return switch (e.type()) {
			case GT -> c > 0;
			case GTE -> c >= 0;
			case LT -> c < 0;
			default -> c <= 0;
		};
	}

	private static Filter.Expression asExpr(Filter.@Nullable Operand op) {
		if (op instanceof Filter.Group g) {
			return g.content();
		}
		return (Filter.Expression) Objects.requireNonNull(op);
	}

	private static String key(Filter.Expression e) {
		return ((Filter.Key) e.left()).key();
	}

	private static @Nullable Object value(Filter.Expression e) {
		return e.right() instanceof Filter.Value v ? v.value() : null;
	}

	private static @Nullable String str(@Nullable Object o) {
		return o == null ? null : String.valueOf(o);
	}

}
