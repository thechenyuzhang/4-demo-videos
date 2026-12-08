package dev.lumen.ai;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Cheap reachability probe for the local Ollama server (cached for a few seconds).
 */
@Component
public class OllamaStatus {

	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();

	private final String baseUrl;

	private volatile long checkedAt;

	private volatile boolean up;

	public OllamaStatus(@Value("${spring.ai.ollama.base-url}") String baseUrl) {
		this.baseUrl = baseUrl;
	}

	public boolean isUp() {
		long now = System.currentTimeMillis();
		if (now - checkedAt < 5_000) {
			return up;
		}
		try {
			HttpResponse<Void> res = http.send(HttpRequest.newBuilder(URI.create(baseUrl + "/api/version"))
				.timeout(Duration.ofSeconds(2))
				.GET()
				.build(), HttpResponse.BodyHandlers.discarding());
			up = res.statusCode() == 200;
		}
		catch (Exception ex) {
			up = false;
		}
		checkedAt = now;
		return up;
	}

}
