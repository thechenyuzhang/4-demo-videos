package dev.lumen.library;

/**
 * A key concept extracted from a paper. {@code key} is the normalized English name used
 * to link papers that share the concept.
 */
public record Concept(String key, String name, String nameZh, double weight) {

	public String label() {
		return (nameZh != null && !nameZh.isBlank()) ? nameZh : name;
	}

	/** Lower-case, punctuation-free, naive singular form: "Large Language Models" → "large language model". */
	public static String normalize(String name) {
		String s = name.toLowerCase().replaceAll("[^a-z0-9\\s-]", " ").replace('-', ' ').replaceAll("\\s+", " ").trim();
		StringBuilder out = new StringBuilder();
		for (String w : s.split(" ")) {
			w = singular(w);
			if (!out.isEmpty()) {
				out.append(' ');
			}
			out.append(w);
		}
		return out.toString();
	}

	private static String singular(String w) {
		if (w.length() <= 3 || !w.endsWith("s") || w.endsWith("ss") || w.endsWith("us") || w.endsWith("is")
				|| w.endsWith("ics")) {
			return w;
		}
		if (w.endsWith("ies") && w.length() > 4) {
			return w.substring(0, w.length() - 3) + "y";
		}
		if (w.endsWith("ches") || w.endsWith("shes") || w.endsWith("xes") || w.endsWith("sses")) {
			return w.substring(0, w.length() - 2);
		}
		return w.substring(0, w.length() - 1);
	}

}
