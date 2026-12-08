package dev.lumen.common;

import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Thin helper around the Jackson 3 mapper for JSON columns and tool payloads.
 */
@Component
public class Json {

	private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {
	};

	private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() {
	};

	private final JsonMapper mapper;

	public Json(JsonMapper mapper) {
		this.mapper = mapper;
	}

	public JsonMapper mapper() {
		return mapper;
	}

	public String write(Object value) {
		return mapper.writeValueAsString(value);
	}

	public JsonNode tree(String json) {
		return mapper.readTree(json);
	}

	public <T> T read(String json, Class<T> type) {
		return mapper.readValue(json, type);
	}

	public <T> T read(String json, TypeReference<T> type) {
		return mapper.readValue(json, type);
	}

	public List<String> stringList(String json) {
		if (json == null || json.isBlank()) {
			return List.of();
		}
		try {
			return mapper.readValue(json, STRING_LIST);
		}
		catch (RuntimeException ex) {
			return List.of();
		}
	}

	public Map<String, Object> map(String json) {
		if (json == null || json.isBlank()) {
			return Map.of();
		}
		try {
			return mapper.readValue(json, MAP);
		}
		catch (RuntimeException ex) {
			return Map.of();
		}
	}

}
