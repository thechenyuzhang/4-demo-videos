package dev.lumen.dashboard;

import java.time.Instant;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Append-only activity feed for the home dashboard.
 */
@Repository
public class ActivityRepository {

	public record Activity(long id, String kind, String title, String detail, String refId, Instant createdAt) {
	}

	private final JdbcClient jdbc;

	public ActivityRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public void log(String kind, String title, String detail, String refId) {
		jdbc.sql("INSERT INTO activity (kind, title, detail, ref_id) VALUES (?, ?, ?, ?)")
			.params(kind, truncate(title, 480), detail == null ? null : truncate(detail, 980), refId)
			.update();
	}

	public List<Activity> recent(int limit) {
		return jdbc.sql("SELECT id, kind, title, detail, ref_id, created_at FROM activity ORDER BY created_at DESC, id DESC LIMIT ?")
			.param(limit)
			.query((rs, i) -> new Activity(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4),
					rs.getString(5), rs.getTimestamp(6).toInstant()))
			.list();
	}

	private static String truncate(String s, int max) {
		return s.length() <= max ? s : s.substring(0, max);
	}

}
