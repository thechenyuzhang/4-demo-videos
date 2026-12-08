package dev.lumen.agent;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import dev.lumen.common.SseStream;
import dev.lumen.rag.Passage;

/**
 * State of one agent turn, shared with the tools through Spring AI's ToolContext:
 * the SSE channel, the citation registry ([n] numbering) and the trace being recorded.
 */
public class AgentRun {

	public static final String CONTEXT_KEY = "lumen.run";

	/** What a tool wants the UI to show for its result. */
	public record ToolReport(String summary, Object preview) {
	}

	private final String conversationId;

	private final SseStream sse;

	private final Map<String, Citation> byChunk = new LinkedHashMap<>();

	private final List<Map<String, Object>> trace = new ArrayList<>();

	private final Map<String, List<String>> progressLog = new HashMap<>();

	private ToolReport report;

	private String currentCallId;

	public AgentRun(String conversationId, SseStream sse) {
		this.conversationId = conversationId;
		this.sse = sse;
	}

	public String conversationId() {
		return conversationId;
	}

	/** Registers a passage and returns its citation number (stable within the turn). */
	public synchronized Citation cite(Passage p, String shortName) {
		Citation existing = byChunk.get(p.chunkId());
		if (existing != null) {
			return existing;
		}
		Citation c = new Citation(byChunk.size() + 1, p.chunkId(), p.paperId(), p.paperTitle(), shortName, p.page(),
				p.text(), Math.round(p.score() * 1000) / 1000.0);
		byChunk.put(p.chunkId(), c);
		sse.send("citation", c);
		return c;
	}

	public synchronized List<Citation> citations() {
		return new ArrayList<>(byChunk.values());
	}

	public synchronized void report(String summary, Object preview) {
		this.report = new ToolReport(summary, preview);
	}

	synchronized ToolReport takeReport() {
		ToolReport r = report;
		report = null;
		return r;
	}

	synchronized void beginCall(String callId) {
		this.currentCallId = callId;
		this.report = null;
	}

	/** A progress line for the running tool (e.g. import pipeline stages). */
	public void progress(String text) {
		synchronized (this) {
			progressLog.computeIfAbsent(String.valueOf(currentCallId), k -> new ArrayList<>()).add(text);
		}
		Map<String, Object> data = new HashMap<>();
		data.put("id", currentCallId);
		data.put("text", text);
		sse.send("tool_progress", data);
	}

	public void emit(String event, Object data) {
		sse.send(event, data);
	}

	synchronized List<String> progressOf(String callId) {
		return new ArrayList<>(progressLog.getOrDefault(callId, List.of()));
	}

	synchronized void trace(Map<String, Object> step) {
		trace.add(step);
	}

	synchronized List<Map<String, Object>> trace() {
		return new ArrayList<>(trace);
	}

}
