package dev.lumen.config;

import java.nio.file.Path;
import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Application settings bound from {@code lumen.*}.
 */
@ConfigurationProperties("lumen")
public record LumenProperties(Path dataDir, Arxiv arxiv, Agent agent, Rag rag) {

	public record Arxiv(String apiUrl, String pdfUrl, Duration minInterval) {
	}

	public record Agent(int maxSteps, int numPredict) {
	}

	public record Rag(int topK, int chunkTokens, int chunkOverlap) {
	}

	public Path pdfDir() {
		return dataDir.resolve("raw/pdfs");
	}

	public Path vectorFile() {
		return dataDir.resolve("vectors.json");
	}

	public Path snapshotDir() {
		return dataDir.resolve("snapshot");
	}

}
