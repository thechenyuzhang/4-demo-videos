package dev.lumen.ai;

import java.util.Map;
import java.util.function.Consumer;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.ollama.api.OllamaChatOptions;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;

import dev.lumen.common.Json;

/**
 * Small façade over the Spring AI {@link ChatClient} for the non-agent features:
 * bounded streaming completions and schema-constrained JSON extraction.
 */
@Service
public class Llm {

	private final ChatClient chat;

	private final Json json;

	public Llm(ChatClient chat, Json json) {
		this.chat = chat;
		this.json = json;
	}

	/** Streams a completion token by token and returns the full text. */
	public String stream(String system, String user, int maxTokens, double temperature, Consumer<String> onToken) {
		StringBuilder full = new StringBuilder();
		chat.prompt()
			.system(system)
			.user(user)
			.options(OllamaChatOptions.builder().temperature(temperature).numPredict(maxTokens))
			.stream()
			.content()
			.doOnNext(t -> {
				full.append(t);
				onToken.accept(t);
			})
			.blockLast();
		return full.toString();
	}

	/**
	 * Asks for JSON that follows {@code schema}: Ollama enforces it with constrained
	 * decoding, which keeps a 4B model's output parseable.
	 */
	public JsonNode structured(String system, String user, Map<String, Object> schema, int maxTokens) {
		String content = chat.prompt()
			.system(system)
			.user(user)
			.options(OllamaChatOptions.builder().temperature(0.0).seed(42).numPredict(maxTokens).format(schema))
			.call()
			.content();
		return json.tree(content == null || content.isBlank() ? "{}" : content);
	}

}
