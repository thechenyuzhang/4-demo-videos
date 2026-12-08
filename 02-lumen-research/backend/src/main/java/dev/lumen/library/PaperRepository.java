package dev.lumen.library;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import dev.lumen.common.Json;

/**
 * Papers and their extracted concepts (H2 via {@link JdbcClient}).
 */
@Repository
public class PaperRepository {

	private static final String COLUMNS = "id, arxiv_id, title, short_name, authors, pub_year, published, abstract_text, categories, tags, tldr, source, pdf_file, page_count, chunk_count, status, summary_md IS NOT NULL AS has_summary, created_at";

	private final JdbcClient jdbc;

	private final Json json;

	public PaperRepository(JdbcClient jdbc, Json json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	public List<Paper> findAll() {
		List<Paper> papers = jdbc.sql("SELECT " + COLUMNS + " FROM papers ORDER BY created_at DESC, id")
			.query(this::map)
			.list();
		Map<String, List<Concept>> concepts = allConcepts();
		return papers.stream().map(p -> p.withConcepts(concepts.getOrDefault(p.id(), List.of()))).toList();
	}

	public Optional<Paper> findById(String id) {
		return jdbc.sql("SELECT " + COLUMNS + " FROM papers WHERE id = ?")
			.param(id)
			.query(this::map)
			.optional()
			.map(p -> p.withConcepts(conceptsOf(p.id())));
	}

	public Optional<Paper> findByArxivId(String arxivId) {
		return jdbc.sql("SELECT " + COLUMNS + " FROM papers WHERE arxiv_id = ?")
			.param(arxivId)
			.query(this::map)
			.optional()
			.map(p -> p.withConcepts(conceptsOf(p.id())));
	}

	public List<Paper> findByIds(List<String> ids) {
		List<Paper> out = new ArrayList<>();
		for (String id : ids) {
			findById(id).ifPresent(out::add);
		}
		return out;
	}

	public void insert(Paper p) {
		jdbc.sql("""
				INSERT INTO papers (id, arxiv_id, title, short_name, authors, pub_year, published, abstract_text, categories,
				  tags, tldr, source, pdf_file, page_count, chunk_count, status, created_at)
				VALUES (:id, :arxiv, :title, :short, :authors, :year, :published, :abstract, :categories, :tags, :tldr,
				  :source, :pdf, :pages, :chunks, :status, :created)
				""")
			.param("id", p.id())
			.param("arxiv", p.arxivId())
			.param("title", p.title())
			.param("short", p.shortName())
			.param("authors", json.write(p.authors()))
			.param("year", p.year())
			.param("published", p.published())
			.param("abstract", p.abstractText())
			.param("categories", json.write(p.categories()))
			.param("tags", json.write(p.tags()))
			.param("tldr", p.tldr())
			.param("source", p.source())
			.param("pdf", p.pdfFile())
			.param("pages", p.pageCount())
			.param("chunks", p.chunkCount())
			.param("status", p.status())
			.param("created", Timestamp.from(p.createdAt() == null ? Instant.now() : p.createdAt()))
			.update();
	}

	@Transactional
	public void saveInsights(String id, String tldr, String shortName, List<String> tags, List<Concept> concepts) {
		jdbc.sql("UPDATE papers SET tldr = ?, short_name = COALESCE(?, short_name), tags = ? WHERE id = ?")
			.params(tldr, shortName, json.write(tags), id)
			.update();
		jdbc.sql("DELETE FROM paper_concepts WHERE paper_id = ?").param(id).update();
		Set<String> seen = new HashSet<>();
		for (Concept c : concepts) {
			if (c.key().isBlank() || !seen.add(c.key())) {
				continue;
			}
			jdbc.sql("INSERT INTO paper_concepts (paper_id, concept_key, name, name_zh, weight) VALUES (?, ?, ?, ?, ?)")
				.params(id, c.key(), c.name(), c.nameZh(), c.weight())
				.update();
		}
	}

	public void saveEmbedding(String id, float[] embedding) {
		jdbc.sql("UPDATE papers SET embedding = ? WHERE id = ?").params(json.write(embedding), id).update();
	}

	public Map<String, float[]> embeddings() {
		Map<String, float[]> out = new HashMap<>();
		jdbc.sql("SELECT id, embedding FROM papers WHERE embedding IS NOT NULL").query((rs, i) -> {
			out.put(rs.getString(1), json.read(rs.getString(2), float[].class));
			return null;
		}).list();
		return out;
	}

	public Optional<String> summary(String id) {
		return jdbc.sql("SELECT summary_md FROM papers WHERE id = ?").param(id).query(String.class).optional();
	}

	public void saveSummary(String id, String markdown) {
		jdbc.sql("UPDATE papers SET summary_md = ? WHERE id = ?").params(markdown, id).update();
	}

	public void delete(String id) {
		jdbc.sql("DELETE FROM papers WHERE id = ?").param(id).update();
	}

	public int count() {
		return jdbc.sql("SELECT COUNT(*) FROM papers").query(Integer.class).single();
	}

	public Map<String, List<Concept>> allConcepts() {
		Map<String, List<Concept>> out = new HashMap<>();
		jdbc.sql("SELECT paper_id, concept_key, name, name_zh, weight FROM paper_concepts ORDER BY weight DESC, name")
			.query((rs, i) -> {
				out.computeIfAbsent(rs.getString(1), k -> new ArrayList<>())
					.add(new Concept(rs.getString(2), rs.getString(3), rs.getString(4), rs.getDouble(5)));
				return null;
			})
			.list();
		return out;
	}

	public List<Concept> conceptsOf(String paperId) {
		return jdbc
			.sql("SELECT concept_key, name, name_zh, weight FROM paper_concepts WHERE paper_id = ? ORDER BY weight DESC, name")
			.param(paperId)
			.query((rs, i) -> new Concept(rs.getString(1), rs.getString(2), rs.getString(3), rs.getDouble(4)))
			.list();
	}

	/**
	 * Resolves a loose reference — paper id, arXiv id/URL, short name ("LoRA") or (part of)
	 * a title — to a paper. Used by agent tools, so it tolerates what small models send.
	 */
	public Optional<Paper> resolve(String ref) {
		if (ref == null || ref.isBlank()) {
			return Optional.empty();
		}
		String raw = ref.trim();
		Optional<Paper> byId = findById(raw);
		if (byId.isPresent()) {
			return byId;
		}
		String arxiv = ArxivIds.extract(raw);
		if (arxiv != null) {
			Optional<Paper> byArxiv = findByArxivId(arxiv);
			if (byArxiv.isPresent()) {
				return byArxiv;
			}
		}
		String q = norm(raw);
		if (q.isEmpty()) {
			return Optional.empty();
		}
		List<Paper> all = findAll();
		for (Paper p : all) {
			if (p.shortName() != null && norm(p.shortName()).equals(q)) {
				return Optional.of(p);
			}
		}
		for (Paper p : all) {
			String t = norm(p.title());
			if (t.equals(q) || (q.length() >= 6 && (t.contains(q) || q.contains(t)))) {
				return Optional.of(p);
			}
		}
		Set<String> qTokens = tokens(q);
		return all.stream()
			.map(p -> Map.entry(p, jaccard(qTokens, tokens(norm(p.title() + " " + nullToEmpty(p.shortName()))))))
			.filter(e -> e.getValue() >= 0.34)
			.max(Comparator.comparingDouble(Map.Entry::getValue))
			.map(Map.Entry::getKey);
	}

	private static String nullToEmpty(String s) {
		return s == null ? "" : s;
	}

	private static String norm(String s) {
		return s.toLowerCase().replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
	}

	private static Set<String> tokens(String s) {
		return Arrays.stream(s.split(" ")).filter(t -> t.length() > 1).collect(Collectors.toSet());
	}

	private static double jaccard(Set<String> a, Set<String> b) {
		if (a.isEmpty() || b.isEmpty()) {
			return 0;
		}
		Set<String> inter = new HashSet<>(a);
		inter.retainAll(b);
		return (double) inter.size() / Math.min(a.size(), b.size() + 0.0) * 0.5
				+ (double) inter.size() / (a.size() + b.size() - inter.size()) * 0.5;
	}

	private Paper map(ResultSet rs, int row) throws SQLException {
		Timestamp created = rs.getTimestamp("created_at");
		int year = rs.getInt("pub_year");
		return new Paper(rs.getString("id"), rs.getString("arxiv_id"), rs.getString("title"), rs.getString("short_name"),
				json.stringList(rs.getString("authors")), rs.wasNull() ? null : year, rs.getString("published"),
				rs.getString("abstract_text"), json.stringList(rs.getString("categories")),
				json.stringList(rs.getString("tags")), rs.getString("tldr"), rs.getString("source"),
				rs.getString("pdf_file"), rs.getInt("page_count"), rs.getInt("chunk_count"), rs.getString("status"),
				rs.getBoolean("has_summary"), created == null ? null : created.toInstant(), List.of());
	}

}
