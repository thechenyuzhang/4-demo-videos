package dev.lumen.library;

import java.time.Instant;
import java.util.List;

/**
 * A paper in the library.
 */
public record Paper(String id, String arxivId, String title, String shortName, List<String> authors, Integer year,
		String published, String abstractText, List<String> categories, List<String> tags, String tldr, String source,
		String pdfFile, int pageCount, int chunkCount, String status, boolean hasSummary, Instant createdAt,
		List<Concept> concepts) {

	public String displayName() {
		return (shortName != null && !shortName.isBlank()) ? shortName : title;
	}

	public String firstAuthorShort() {
		if (authors == null || authors.isEmpty()) {
			return "Unknown";
		}
		String first = authors.get(0);
		String[] parts = first.trim().split("\\s+");
		String last = parts[parts.length - 1];
		return authors.size() > 1 ? last + " et al." : last;
	}

	public Paper withConcepts(List<Concept> list) {
		return new Paper(id, arxivId, title, shortName, authors, year, published, abstractText, categories, tags, tldr,
				source, pdfFile, pageCount, chunkCount, status, hasSummary, createdAt, list);
	}

}
