package dev.lumen.library;

import java.util.List;

/**
 * One result of the arXiv Atom API.
 */
public record ArxivEntry(String arxivId, String title, List<String> authors, Integer year, String published,
		String summary, List<String> categories, String primaryCategory, String absUrl, String pdfUrl) {
}
