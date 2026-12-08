package dev.lumen.notes;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import dev.lumen.common.Ids;

/**
 * Notes and their links to papers.
 */
@Repository
public class NoteRepository {

	private final JdbcClient jdbc;

	public NoteRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public List<Note> findAll() {
		Map<String, List<Note.PaperRef>> links = links(null);
		return jdbc.sql("SELECT id, title, content, origin, conversation_id, pinned, created_at, updated_at FROM notes ORDER BY pinned DESC, updated_at DESC")
			.query((rs, i) -> new Note(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
					rs.getString(5), rs.getBoolean(6), rs.getTimestamp(7).toInstant(), rs.getTimestamp(8).toInstant(),
					links.getOrDefault(rs.getString(1), List.of())))
			.list();
	}

	public Optional<Note> findById(String id) {
		Map<String, List<Note.PaperRef>> links = links(id);
		return jdbc.sql("SELECT id, title, content, origin, conversation_id, pinned, created_at, updated_at FROM notes WHERE id = ?")
			.param(id)
			.query((rs, i) -> new Note(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
					rs.getString(5), rs.getBoolean(6), rs.getTimestamp(7).toInstant(), rs.getTimestamp(8).toInstant(),
					links.getOrDefault(rs.getString(1), List.of())))
			.optional();
	}

	public List<Note> findByPaper(String paperId) {
		List<String> ids = jdbc.sql("SELECT note_id FROM note_papers WHERE paper_id = ?").param(paperId).query(String.class).list();
		List<Note> out = new ArrayList<>();
		ids.forEach(id -> findById(id).ifPresent(out::add));
		return out;
	}

	@Transactional
	public Note create(String title, String content, String origin, String conversationId, List<String> paperIds,
			Instant at) {
		String id = Ids.next("note");
		Timestamp ts = Timestamp.from(at == null ? Instant.now() : at);
		jdbc.sql("INSERT INTO notes (id, title, content, origin, conversation_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
			.params(id, title, content, origin, conversationId, ts, ts)
			.update();
		link(id, paperIds);
		return findById(id).orElseThrow();
	}

	@Transactional
	public Optional<Note> update(String id, String title, String content, Boolean pinned, List<String> paperIds) {
		int n = jdbc.sql("UPDATE notes SET title = COALESCE(?, title), content = COALESCE(?, content), pinned = COALESCE(?, pinned), updated_at = CURRENT_TIMESTAMP WHERE id = ?")
			.params(title, content, pinned, id)
			.update();
		if (n == 0) {
			return Optional.empty();
		}
		if (paperIds != null) {
			jdbc.sql("DELETE FROM note_papers WHERE note_id = ?").param(id).update();
			link(id, paperIds);
		}
		return findById(id);
	}

	public boolean delete(String id) {
		return jdbc.sql("DELETE FROM notes WHERE id = ?").param(id).update() > 0;
	}

	public int count() {
		return jdbc.sql("SELECT COUNT(*) FROM notes").query(Integer.class).single();
	}

	private void link(String noteId, List<String> paperIds) {
		if (paperIds == null) {
			return;
		}
		for (String pid : new LinkedHashSet<>(paperIds)) {
			Integer exists = jdbc.sql("SELECT COUNT(*) FROM papers WHERE id = ?").param(pid).query(Integer.class).single();
			if (exists != null && exists > 0) {
				jdbc.sql("INSERT INTO note_papers (note_id, paper_id) VALUES (?, ?)").params(noteId, pid).update();
			}
		}
	}

	private Map<String, List<Note.PaperRef>> links(String noteId) {
		Map<String, List<Note.PaperRef>> out = new HashMap<>();
		String sql = "SELECT np.note_id, p.id, p.title, p.short_name FROM note_papers np JOIN papers p ON p.id = np.paper_id"
				+ (noteId == null ? "" : " WHERE np.note_id = ?") + " ORDER BY p.pub_year";
		var spec = jdbc.sql(sql);
		if (noteId != null) {
			spec = spec.param(noteId);
		}
		spec.query((rs, i) -> {
			out.computeIfAbsent(rs.getString(1), k -> new ArrayList<>())
				.add(new Note.PaperRef(rs.getString(2), rs.getString(3), rs.getString(4)));
			return null;
		}).list();
		return out;
	}

}
