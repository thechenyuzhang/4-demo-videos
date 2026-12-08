package dev.lumen.agent;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.ai.chat.messages.AssistantMessage;
import tools.jackson.databind.JsonNode;

import dev.lumen.common.Ids;
import dev.lumen.common.Json;

/**
 * Recovers tool calls that a small model printed as text ({@code <tool_call>{...}</tool_call>}
 * or a bare JSON object) instead of emitting them natively.
 */
final class ToolCallRepair {

	private static final Pattern TAGGED = Pattern.compile("<tool_call>\\s*(\\{.*?})\\s*</tool_call>", Pattern.DOTALL);

	private ToolCallRepair() {
	}

	record Repaired(String text, List<AssistantMessage.ToolCall> calls) {
	}

	static Repaired repair(String text, Json json, List<String> toolNames) {
		if (text == null || (!text.contains("<tool_call>") && !text.contains("\"name\""))) {
			return new Repaired(text, List.of());
		}
		List<AssistantMessage.ToolCall> calls = new ArrayList<>();
		Matcher m = TAGGED.matcher(text);
		StringBuilder rest = new StringBuilder();
		while (m.find()) {
			parse(m.group(1), json, toolNames).ifPresent(calls::add);
			m.appendReplacement(rest, "");
		}
		m.appendTail(rest);
		if (calls.isEmpty()) {
			String trimmed = text.trim();
			if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
				parse(trimmed, json, toolNames).ifPresent(calls::add);
				if (!calls.isEmpty()) {
					return new Repaired("", calls);
				}
			}
			return new Repaired(text, List.of());
		}
		return new Repaired(rest.toString().trim(), calls);
	}

	private static java.util.Optional<AssistantMessage.ToolCall> parse(String raw, Json json, List<String> toolNames) {
		try {
			JsonNode node = json.tree(raw);
			String name = node.path("name").asString("");
			if (!toolNames.contains(name)) {
				return java.util.Optional.empty();
			}
			JsonNode args = node.has("arguments") ? node.get("arguments") : node.path("parameters");
			String argJson = args.isString() ? args.asString() : json.write(args);
			return java.util.Optional.of(new AssistantMessage.ToolCall(Ids.next("call"), "function", name, argJson));
		}
		catch (RuntimeException ex) {
			return java.util.Optional.empty();
		}
	}

}
