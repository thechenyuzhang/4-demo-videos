package dev.lumen.rag;

import java.util.Collection;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.stereotype.Service;

import dev.lumen.config.LumenProperties;

/**
 * Semantic retrieval over paper chunks through the Spring AI vector store API.
 */
@Service
public class Retriever {

	/** qwen3-embedding is instruction-aware: queries get a task prefix, documents do not. */
	private static final String QUERY_INSTRUCT = "Instruct: Given a research question, retrieve passages from scientific papers that answer it\nQuery: ";

	private final ChunkStore store;

	private final LumenProperties props;

	public Retriever(ChunkStore store, LumenProperties props) {
		this.store = store;
		this.props = props;
	}

	public List<Passage> search(String query, int topK, Collection<String> paperIds) {
		if (query == null || query.isBlank() || store.size() == 0) {
			return List.of();
		}
		int k = Math.max(1, Math.min(topK <= 0 ? props.rag().topK() : topK, 8));
		SearchRequest.Builder request = SearchRequest.builder()
			.query(QUERY_INSTRUCT + query.trim())
			.topK(k)
			.similarityThreshold(0.2);
		if (paperIds != null && !paperIds.isEmpty()) {
			String list = paperIds.stream().map(id -> "'" + id.replace("'", "") + "'").collect(Collectors.joining(","));
			request.filterExpression("paperId in [" + list + "]");
		}
		List<Document> docs = store.similaritySearch(request.build());
		return docs.stream().map(Retriever::toPassage).toList();
	}

	static Passage toPassage(Document d) {
		var md = d.getMetadata();
		int page = md.get("page") instanceof Number n ? n.intValue() : 1;
		return new Passage(d.getId(), String.valueOf(md.get("paperId")), String.valueOf(md.getOrDefault("title", "")),
				page, d.getText() == null ? "" : d.getText(), d.getScore() == null ? 0 : d.getScore());
	}

}
