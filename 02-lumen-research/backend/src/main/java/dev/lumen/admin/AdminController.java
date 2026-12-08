package dev.lumen.admin;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import dev.lumen.agent.AgentService;
import dev.lumen.agent.ConversationRepository;
import dev.lumen.common.Json;
import dev.lumen.common.SseStream;
import dev.lumen.dashboard.ActivityRepository;
import dev.lumen.library.ArxivIds;
import dev.lumen.library.ImportService;
import dev.lumen.library.Paper;
import dev.lumen.library.PaperRepository;
import dev.lumen.notes.Note;
import dev.lumen.notes.NoteRepository;

/**
 * Seeding (8 landmark papers + Chinese notes + one recorded agent conversation), demo
 * snapshot and reset.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

	private static final Logger log = LoggerFactory.getLogger(AdminController.class);

	private final ImportService imports;

	private final PaperRepository papers;

	private final NoteRepository notes;

	private final ConversationRepository conversations;

	private final ActivityRepository activity;

	private final AgentService agent;

	private final SnapshotService snapshots;

	private final Json json;

	private final ExecutorService workers;

	public AdminController(ImportService imports, PaperRepository papers, NoteRepository notes,
			ConversationRepository conversations, ActivityRepository activity, AgentService agent,
			SnapshotService snapshots, Json json, ExecutorService lumenWorkers) {
		this.imports = imports;
		this.papers = papers;
		this.notes = notes;
		this.conversations = conversations;
		this.activity = activity;
		this.agent = agent;
		this.snapshots = snapshots;
		this.json = json;
		this.workers = lumenWorkers;
	}

	/** Idempotent: imports missing seed papers, adds missing notes, records one conversation, snapshots. */
	@PostMapping(path = "/seed", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	SseEmitter seed() {
		SseStream sse = new SseStream(json);
		workers.submit(() -> {
			try {
				int i = 1;
				for (String id : SeedData.PAPERS) {
					String prefix = "[" + i++ + "/" + SeedData.PAPERS.size() + "] arXiv:" + id;
					if (papers.findByArxivId(id).isPresent()) {
						line(sse, prefix + " 已存在，跳过");
						continue;
					}
					long t0 = System.currentTimeMillis();
					Paper p = imports.importArxivNow(id, null);
					line(sse, prefix + " ✓ " + p.title() + "（" + p.pageCount() + " 页 / " + p.chunkCount() + " 片段，"
							+ (System.currentTimeMillis() - t0) / 1000 + " s）");
				}
				List<String> existingTitles = notes.findAll().stream().map(Note::title).toList();
				for (SeedData.SeedNote n : SeedData.NOTES) {
					if (existingTitles.contains(n.title())) {
						continue;
					}
					Instant at = Instant.now().minus(Duration.ofDays(n.daysAgo())).minus(Duration.ofMinutes(37L * n.daysAgo()));
					List<String> ids = n.arxivIds().stream().map(ArxivIds::paperId).toList();
					Note note = notes.create(n.title(), n.content().strip(), "user", null, ids, at);
					if (n.pinned()) {
						notes.update(note.id(), null, null, true, null);
					}
					activity.log("note", n.title(), "新建笔记", note.id());
					line(sse, "笔记 ✓ " + n.title());
				}
				if (conversations.count() == 0) {
					line(sse, "录制示例对话：" + SeedData.SEED_QUESTION);
					agent.run(null, SeedData.SEED_QUESTION, SseStream.detached(json));
					line(sse, "示例对话 ✓");
				}
				snapshots.snapshot();
				line(sse, "快照已保存，可随时 reset 回到此状态");
				sse.send("done", Map.of("papers", papers.count()));
				sse.complete();
			}
			catch (Exception ex) {
				log.error("Seed failed", ex);
				sse.error(ex);
			}
		});
		return sse.emitter();
	}

	@PostMapping("/snapshot")
	Map<String, Object> snapshot() {
		snapshots.snapshot();
		return Map.of("ok", true);
	}

	@PostMapping("/reset")
	Map<String, Object> reset() {
		snapshots.restore();
		return Map.of("ok", true, "papers", papers.count());
	}

	private void line(SseStream sse, String text) {
		log.info("seed: {}", text);
		sse.send("log", Map.of("text", text));
	}

}
