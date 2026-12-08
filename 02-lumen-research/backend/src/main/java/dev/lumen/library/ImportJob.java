package dev.lumen.library;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

import dev.lumen.common.SseStream;

/**
 * Progress of one import through the pipeline 下载 → 解析 → 切块 → 向量化 → 入库.
 */
public class ImportJob {

	public static final List<String> STAGES = List.of("download", "parse", "chunk", "embed", "index");

	private static final Map<String, String> LABELS = Map.of("download", "下载", "parse", "解析", "chunk", "切块", "embed",
			"向量化", "index", "入库");

	public record Stage(String key, String label, String status, String detail) {
	}

	public record View(String id, String source, String input, String title, String status, String paperId,
			String error, int progress, List<Stage> stages, Instant startedAt, Instant finishedAt) {
	}

	private final String id;

	private final String source;

	private final String input;

	private final Instant startedAt = Instant.now();

	private final Map<String, Stage> stages = new LinkedHashMap<>();

	private final List<SseStream> listeners = new CopyOnWriteArrayList<>();

	private final List<Consumer<View>> callbacks = new CopyOnWriteArrayList<>();

	private String title;

	private String status = "running";

	private String paperId;

	private String error;

	private int progress;

	private Instant finishedAt;

	public ImportJob(String id, String source, String input) {
		this.id = id;
		this.source = source;
		this.input = input;
		for (String key : STAGES) {
			stages.put(key, new Stage(key, LABELS.get(key), "pending", null));
		}
	}

	public String id() {
		return id;
	}

	public synchronized View view() {
		return new View(id, source, input, title, status, paperId, error, progress, new ArrayList<>(stages.values()),
				startedAt, finishedAt);
	}

	public boolean finished() {
		return !"running".equals(status);
	}

	public void addListener(SseStream sse) {
		listeners.add(sse);
		sse.send("job", view());
		if (finished()) {
			sse.complete();
		}
	}

	public void onUpdate(Consumer<View> callback) {
		callbacks.add(callback);
	}

	public void title(String t) {
		synchronized (this) {
			this.title = t;
		}
		broadcast();
	}

	public void stage(String key, String stageStatus, String detail) {
		synchronized (this) {
			Stage s = stages.get(key);
			stages.put(key, new Stage(key, s.label(), stageStatus, detail));
			int done = (int) stages.values().stream().filter(x -> "done".equals(x.status())).count();
			progress = Math.max(progress, done * 20);
		}
		broadcast();
	}

	public void progress(int pct, String key, String detail) {
		synchronized (this) {
			progress = Math.max(progress, Math.min(99, pct));
			Stage s = stages.get(key);
			stages.put(key, new Stage(key, s.label(), "active", detail));
		}
		broadcast();
	}

	public void done(String pid, String t) {
		synchronized (this) {
			this.paperId = pid;
			this.title = t;
			this.status = "done";
			this.progress = 100;
			this.finishedAt = Instant.now();
		}
		broadcast();
		listeners.forEach(SseStream::complete);
	}

	public void fail(String message) {
		synchronized (this) {
			this.error = message;
			this.status = "error";
			this.finishedAt = Instant.now();
			stages.replaceAll((k, s) -> "active".equals(s.status()) ? new Stage(k, s.label(), "error", message) : s);
		}
		broadcast();
		listeners.forEach(SseStream::complete);
	}

	private void broadcast() {
		View v = view();
		for (SseStream l : listeners) {
			l.send("job", v);
		}
		for (Consumer<View> c : callbacks) {
			c.accept(v);
		}
	}

}
