package dev.lumen.library;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses arXiv identifiers out of ids, "arXiv:" references and abs/pdf URLs.
 */
public final class ArxivIds {

	private static final Pattern NEW_STYLE = Pattern.compile("(\\d{4}\\.\\d{4,5})(v\\d+)?");

	private static final Pattern OLD_STYLE = Pattern.compile("([a-z\\-]+(?:\\.[A-Z]{2})?/\\d{7})(v\\d+)?");

	private ArxivIds() {
	}

	/** Returns the version-less id, e.g. {@code 2005.11401}, or null. */
	public static String extract(String text) {
		if (text == null) {
			return null;
		}
		Matcher m = NEW_STYLE.matcher(text);
		if (m.find()) {
			return m.group(1);
		}
		m = OLD_STYLE.matcher(text);
		if (m.find()) {
			return m.group(1);
		}
		return null;
	}

	public static String paperId(String arxivId) {
		return "ax-" + arxivId.replace('/', '_');
	}

}
