package dev.lumen.rag;

/**
 * A retrieved chunk of a paper, with the page it starts on.
 */
public record Passage(String chunkId, String paperId, String paperTitle, int page, String text, double score) {
}
