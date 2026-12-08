package dev.lumen.library;

import java.text.Normalizer;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * BibTeX entries for papers (Google-Scholar-style keys, e.g. {@code vaswani2017attention}).
 */
public final class Bibtex {

	private static final Set<String> STOP = Set.of("a", "an", "the", "on", "of", "for", "in", "is", "to", "and", "with",
			"at", "by", "via", "towards", "toward");

	private Bibtex() {
	}

	public static String key(String firstAuthor, Integer year, String title) {
		String last = firstAuthor == null || firstAuthor.isBlank() ? "anon" : firstAuthor.trim().replaceAll(".*\\s", "");
		String word = "";
		for (String w : title.toLowerCase().split("[^a-z0-9]+")) {
			if (!w.isBlank() && !STOP.contains(w)) {
				word = w;
				break;
			}
		}
		return ascii(last).toLowerCase() + (year == null ? "" : year) + word;
	}

	public static String entry(Paper p) {
		String first = p.authors().isEmpty() ? null : p.authors().get(0);
		String key = key(first, p.year(), p.title());
		String authors = p.authors().isEmpty() ? "Unknown" : String.join(" and ", p.authors());
		StringBuilder sb = new StringBuilder();
		if (p.arxivId() != null) {
			sb.append("@article{").append(key).append(",\n");
			field(sb, "title", p.title());
			field(sb, "author", authors);
			field(sb, "journal", "arXiv preprint arXiv:" + p.arxivId());
			if (p.year() != null) {
				field(sb, "year", String.valueOf(p.year()));
			}
			field(sb, "eprint", p.arxivId());
			field(sb, "archivePrefix", "arXiv");
			field(sb, "url", "https://arxiv.org/abs/" + p.arxivId());
		}
		else {
			sb.append("@misc{").append(key).append(",\n");
			field(sb, "title", p.title());
			field(sb, "author", authors);
			if (p.year() != null) {
				field(sb, "year", String.valueOf(p.year()));
			}
			field(sb, "note", "Imported PDF");
		}
		sb.setLength(sb.length() - 2);
		sb.append("\n}");
		return sb.toString();
	}

	public static String entry(ArxivEntry e) {
		Paper p = new Paper("", e.arxivId(), e.title(), null, e.authors(), e.year(), e.published(), e.summary(),
				e.categories(), List.of(), null, "arxiv", null, 0, 0, "ready", false, null, List.of());
		return entry(p);
	}

	public static String all(List<Paper> papers) {
		return papers.stream().map(Bibtex::entry).collect(Collectors.joining("\n\n"));
	}

	private static void field(StringBuilder sb, String name, String value) {
		sb.append("  ").append(name).append(" = {").append(value.replace("{", "").replace("}", "")).append("},\n");
	}

	private static String ascii(String s) {
		return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("[^A-Za-z]", "");
	}

}
