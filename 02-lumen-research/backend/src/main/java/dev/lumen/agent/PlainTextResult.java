package dev.lumen.agent;

import java.lang.reflect.Type;

import org.springframework.ai.tool.execution.ToolCallResultConverter;

/**
 * Passes tool results to the model as plain text instead of a JSON-escaped string, which
 * is much easier for a 4B model to read.
 */
public class PlainTextResult implements ToolCallResultConverter {

	@Override
	public String convert(Object result, Type returnType) {
		return result == null ? "" : result.toString();
	}

}
