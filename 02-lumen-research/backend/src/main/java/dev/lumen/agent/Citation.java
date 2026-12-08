package dev.lumen.agent;

/**
 * A numbered source passage the agent may cite as [n].
 */
public record Citation(int n, String chunkId, String paperId, String paperTitle, String shortName, int page,
		String text, double score) {
}
