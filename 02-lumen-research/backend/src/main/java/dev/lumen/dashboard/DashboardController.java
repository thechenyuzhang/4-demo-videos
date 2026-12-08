package dev.lumen.dashboard;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.lumen.agent.ConversationRepository;
import dev.lumen.ai.OllamaStatus;
import dev.lumen.library.Paper;
import dev.lumen.library.PaperRepository;
import dev.lumen.notes.NoteRepository;
import dev.lumen.rag.ChunkStore;
import dev.lumen.review.ReviewRepository;

/**
 * Home dashboard data and the health probe.
 */
@RestController
public class DashboardController {

	private final PaperRepository papers;

	private final NoteRepository notes;

	private final ConversationRepository conversations;

	private final ReviewRepository reviews;

	private final ActivityRepository activity;

	private final ChunkStore chunks;

	private final OllamaStatus ollama;

	private final JdbcClient jdbc;

	private final String chatModel;

	private final String embedModel;

	public DashboardController(PaperRepository papers, NoteRepository notes, ConversationRepository conversations,
			ReviewRepository reviews, ActivityRepository activity, ChunkStore chunks, OllamaStatus ollama,
			JdbcClient jdbc, @Value("${spring.ai.ollama.chat.model}") String chatModel,
			@Value("${spring.ai.ollama.embedding.model}") String embedModel) {
		this.papers = papers;
		this.notes = notes;
		this.conversations = conversations;
		this.reviews = reviews;
		this.activity = activity;
		this.chunks = chunks;
		this.ollama = ollama;
		this.jdbc = jdbc;
		this.chatModel = chatModel;
		this.embedModel = embedModel;
	}

	@GetMapping("/api/health")
	Map<String, Object> health() {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("status", "ok");
		m.put("ollama", ollama.isUp());
		m.put("chatModel", chatModel);
		m.put("embedModel", embedModel);
		m.put("papers", papers.count());
		m.put("chunks", chunks.size());
		return m;
	}

	@GetMapping("/api/dashboard")
	Map<String, Object> dashboard() {
		List<Paper> all = papers.findAll();
		Map<String, Object> stats = new LinkedHashMap<>();
		stats.put("papers", all.size());
		stats.put("pages", all.stream().mapToInt(Paper::pageCount).sum());
		stats.put("chunks", chunks.size());
		stats.put("concepts", jdbc.sql("SELECT COUNT(DISTINCT concept_key) FROM paper_concepts").query(Integer.class).single());
		stats.put("notes", notes.count());
		stats.put("conversations", conversations.count());
		stats.put("reviews", reviews.count());
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("stats", stats);
		m.put("recentPapers", all.stream().limit(4).toList());
		m.put("conversations", conversations.findAll().stream().limit(4).toList());
		m.put("activity", activity.recent(12));
		m.put("years", jdbc.sql("SELECT pub_year, COUNT(*) FROM papers WHERE pub_year IS NOT NULL GROUP BY pub_year ORDER BY pub_year")
			.query((rs, i) -> Map.of("year", rs.getInt(1), "count", rs.getInt(2)))
			.list());
		m.put("ollama", ollama.isUp());
		m.put("chatModel", chatModel);
		m.put("embedModel", embedModel);
		return m;
	}

}
