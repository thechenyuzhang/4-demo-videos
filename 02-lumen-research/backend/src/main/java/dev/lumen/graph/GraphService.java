package dev.lumen.graph;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;

import dev.lumen.library.Concept;
import dev.lumen.library.Paper;
import dev.lumen.library.PaperRepository;
import dev.lumen.rag.ChunkStore;

/**
 * Knowledge graph: papers and their LLM-extracted concepts as nodes; edges from
 * paper→concept membership and paper↔paper embedding similarity.
 */
@Service
public class GraphService {

	public record Node(String id, String type, String label, String sub, double size, Map<String, Object> data) {
	}

	public record Edge(String source, String target, String type, double weight) {
	}

	public record Graph(List<Node> nodes, List<Edge> edges) {
	}

	private final PaperRepository papers;

	private final ChunkStore chunks;

	public GraphService(PaperRepository papers, ChunkStore chunks) {
		this.papers = papers;
		this.chunks = chunks;
	}

	public Graph build() {
		List<Paper> all = papers.findAll();
		Map<String, float[]> embeddings = papers.embeddings();
		List<Node> nodes = new ArrayList<>();
		List<Edge> edges = new ArrayList<>();
		Map<String, List<Paper>> conceptPapers = new LinkedHashMap<>();
		Map<String, Concept> conceptInfo = new LinkedHashMap<>();
		for (Paper p : all) {
			for (Concept c : p.concepts()) {
				conceptPapers.computeIfAbsent(c.key(), k -> new ArrayList<>()).add(p);
				conceptInfo.putIfAbsent(c.key(), c);
			}
		}
		for (Paper p : all) {
			Map<String, Object> data = new LinkedHashMap<>();
			data.put("paperId", p.id());
			data.put("title", p.title());
			data.put("year", p.year());
			data.put("tldr", p.tldr());
			data.put("authors", p.authors().size() > 3 ? p.authors().subList(0, 3) : p.authors());
			data.put("tags", p.tags());
			data.put("chunkCount", p.chunkCount());
			data.put("concepts", p.concepts().stream().map(Concept::label).toList());
			nodes.add(new Node(p.id(), "paper", p.displayName(), p.year() == null ? "" : String.valueOf(p.year()),
					10 + Math.min(8, p.chunkCount() / 12.0), data));
		}
		// Broader concepts: a paper whose concept "vision transformer" contains another paper's
		// concept "transformer" (as whole words) is also linked to that broader concept.
		Map<String, Map<String, Double>> derived = new LinkedHashMap<>();
		for (String broad : conceptInfo.keySet()) {
			for (Paper p : all) {
				if (conceptPapers.get(broad).contains(p)) {
					continue;
				}
				p.concepts().stream()
					.filter(x -> containsPhrase(x.key(), broad))
					.findFirst()
					.ifPresent(x -> derived.computeIfAbsent(broad, k -> new LinkedHashMap<>()).put(p.id(), 0.55));
			}
		}
		Map<String, Paper> byId = new LinkedHashMap<>();
		all.forEach(p -> byId.put(p.id(), p));
		for (Map.Entry<String, List<Paper>> e : conceptPapers.entrySet()) {
			Map<String, Double> extra = derived.getOrDefault(e.getKey(), Map.of());
			extra.keySet().forEach(id -> {
				if (!e.getValue().contains(byId.get(id))) {
					e.getValue().add(byId.get(id));
				}
			});
		}
		for (Map.Entry<String, List<Paper>> e : conceptPapers.entrySet()) {
			Concept c = conceptInfo.get(e.getKey());
			Map<String, Object> data = new LinkedHashMap<>();
			data.put("name", c.name());
			data.put("nameZh", c.nameZh());
			data.put("papers", e.getValue().stream().map(p -> Map.of("id", p.id(), "label", p.displayName())).toList());
			nodes.add(new Node("c:" + e.getKey(), "concept", c.label(), c.name(), 4 + 2.5 * e.getValue().size(), data));
			for (Paper p : e.getValue()) {
				double w = p.concepts().stream().filter(x -> x.key().equals(e.getKey())).mapToDouble(Concept::weight)
					.findFirst().orElse(0.55);
				edges.add(new Edge(p.id(), "c:" + e.getKey(), "concept", w));
			}
		}
		// Similarity edges: each paper links to its two nearest neighbours above a floor.
		Set<String> seen = new HashSet<>();
		for (Paper a : all) {
			float[] ea = vector(a, embeddings);
			if (ea == null) {
				continue;
			}
			List<Map.Entry<Paper, Double>> sims = new ArrayList<>();
			for (Paper b : all) {
				if (a == b) {
					continue;
				}
				float[] eb = vector(b, embeddings);
				if (eb != null) {
					sims.add(Map.entry(b, ChunkStore.cosine(ea, eb)));
				}
			}
			sims.sort(Map.Entry.<Paper, Double>comparingByValue(Comparator.reverseOrder()));
			for (Map.Entry<Paper, Double> s : sims.subList(0, Math.min(2, sims.size()))) {
				String key = a.id().compareTo(s.getKey().id()) < 0 ? a.id() + "|" + s.getKey().id() : s.getKey().id() + "|" + a.id();
				if (s.getValue() >= 0.35 && seen.add(key)) {
					edges.add(new Edge(a.id(), s.getKey().id(), "similar", Math.round(s.getValue() * 1000) / 1000.0));
				}
			}
		}
		return new Graph(nodes, edges);
	}

	/** True when {@code broad} appears in {@code specific} as a whole-word phrase (and is not identical). */
	static boolean containsPhrase(String specific, String broad) {
		if (specific.equals(broad) || broad.length() < 4) {
			return false;
		}
		return (" " + specific + " ").contains(" " + broad + " ");
	}

	private float[] vector(Paper p, Map<String, float[]> embeddings) {
		float[] e = embeddings.get(p.id());
		return e != null ? e : chunks.centroid(p.id());
	}

}
