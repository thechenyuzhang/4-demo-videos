package dev.lumen.agent;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import dev.lumen.common.Ids;
import dev.lumen.common.Json;

/**
 * Conversations and the rich, UI-facing message log (answer, trace, citations). The
 * model-facing memory lives in Spring AI's session store.
 */
@Repository
public class ConversationRepository {

	public record Conversation(String id, String title, Instant createdAt, Instant updatedAt, int messageCount) {
	}

	public record ChatMessage(String id, String conversationId, String role, String content, Object trace,
			Object citations, Long elapsedMs, Instant createdAt) {
	}

	private final JdbcClient jdbc;

	private final Json json;

	public ConversationRepository(JdbcClient jdbc, Json json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	public List<Conversation> findAll() {
		return jdbc.sql("""
				SELECT c.id, c.title, c.created_at, c.updated_at, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id)
				FROM conversations c ORDER BY c.updated_at DESC
				""")
			.query((rs, i) -> new Conversation(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant(),
					rs.getTimestamp(4).toInstant(), rs.getInt(5)))
			.list();
	}

	public Optional<Conversation> findById(String id) {
		return jdbc.sql("SELECT id, title, created_at, updated_at, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = ?) FROM conversations WHERE id = ?")
			.params(id, id)
			.query((rs, i) -> new Conversation(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant(),
					rs.getTimestamp(4).toInstant(), rs.getInt(5)))
			.optional();
	}

	public Conversation create(String title, Instant at) {
		String id = Ids.next("conv");
		Timestamp ts = Timestamp.from(at == null ? Instant.now() : at);
		jdbc.sql("INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)").params(id, title, ts, ts).update();
		return findById(id).orElseThrow();
	}

	public void touch(String id) {
		jdbc.sql("UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?").param(id).update();
	}

	public void rename(String id, String title) {
		jdbc.sql("UPDATE conversations SET title = ? WHERE id = ?").params(title, id).update();
	}

	public boolean delete(String id) {
		return jdbc.sql("DELETE FROM conversations WHERE id = ?").param(id).update() > 0;
	}

	public int count() {
		return jdbc.sql("SELECT COUNT(*) FROM conversations").query(Integer.class).single();
	}

	public String addMessage(String conversationId, String role, String content, Object trace, Object citations,
			Long elapsedMs, Instant at) {
		String id = Ids.next("msg");
		jdbc.sql("INSERT INTO messages (id, conversation_id, role, content, trace, citations, elapsed_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
			.params(id, conversationId, role, content, trace == null ? null : json.write(trace),
					citations == null ? null : json.write(citations), elapsedMs,
					Timestamp.from(at == null ? Instant.now() : at))
			.update();
		return id;
	}

	public List<ChatMessage> messages(String conversationId) {
		return jdbc.sql("SELECT id, conversation_id, role, content, trace, citations, elapsed_ms, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at, id")
			.param(conversationId)
			.query((rs, i) -> new ChatMessage(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
					parse(rs.getString(5)), parse(rs.getString(6)), rs.getObject(7) == null ? null : rs.getLong(7),
					rs.getTimestamp(8).toInstant()))
			.list();
	}

	private Object parse(String s) {
		return s == null ? null : json.read(s, Object.class);
	}

}
