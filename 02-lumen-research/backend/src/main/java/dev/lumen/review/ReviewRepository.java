package dev.lumen.review;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import dev.lumen.common.Ids;
import dev.lumen.common.Json;

/**
 * Saved literature reviews.
 */
@Repository
public class ReviewRepository {

	public record Review(String id, String topic, List<String> paperIds, String content, Object citations,
			Instant createdAt) {
	}

	private final JdbcClient jdbc;

	private final Json json;

	public ReviewRepository(JdbcClient jdbc, Json json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	public String save(String topic, List<String> paperIds, String content, Object citations) {
		String id = Ids.next("rev");
		jdbc.sql("INSERT INTO reviews (id, topic, paper_ids, content, citations) VALUES (?, ?, ?, ?, ?)")
			.params(id, topic, json.write(paperIds), content, json.write(citations))
			.update();
		return id;
	}

	public List<Review> findAll() {
		return jdbc.sql("SELECT id, topic, paper_ids, content, citations, created_at FROM reviews ORDER BY created_at DESC")
			.query((rs, i) -> new Review(rs.getString(1), rs.getString(2), json.stringList(rs.getString(3)),
					rs.getString(4), rs.getString(5) == null ? null : json.read(rs.getString(5), Object.class),
					rs.getTimestamp(6).toInstant()))
			.list();
	}

	public Optional<Review> findById(String id) {
		return findAll().stream().filter(r -> r.id().equals(id)).findFirst();
	}

	public boolean delete(String id) {
		return jdbc.sql("DELETE FROM reviews WHERE id = ?").param(id).update() > 0;
	}

	public int count() {
		return jdbc.sql("SELECT COUNT(*) FROM reviews").query(Integer.class).single();
	}

}
