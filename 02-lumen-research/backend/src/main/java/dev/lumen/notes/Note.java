package dev.lumen.notes;

import java.time.Instant;
import java.util.List;

/**
 * A markdown research note, written by the user or saved by the agent.
 */
public record Note(String id, String title, String content, String origin, String conversationId, boolean pinned,
		Instant createdAt, Instant updatedAt, List<PaperRef> papers) {

	public record PaperRef(String id, String title, String shortName) {
	}

}
