package dev.lumen.common;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Thread-safe wrapper around {@link SseEmitter}: typed events with JSON payloads, and
 * silent no-ops once the browser has gone away.
 */
public class SseStream {

	private static final Logger log = LoggerFactory.getLogger(SseStream.class);

	private final SseEmitter emitter;

	private final Json json;

	private final AtomicBoolean open = new AtomicBoolean(true);

	public SseStream(Json json) {
		this.json = json;
		this.emitter = new SseEmitter(0L);
		this.emitter.onCompletion(() -> open.set(false));
		this.emitter.onTimeout(() -> open.set(false));
		this.emitter.onError(e -> open.set(false));
	}

	/** A stream nobody listens to (used when the seeder runs the agent headlessly). */
	public static SseStream detached(Json json) {
		SseStream s = new SseStream(json);
		s.open.set(false);
		return s;
	}

	public SseEmitter emitter() {
		return emitter;
	}

	public boolean isOpen() {
		return open.get();
	}

	public synchronized void send(String event, Object data) {
		if (!open.get()) {
			return;
		}
		try {
			emitter.send(SseEmitter.event().name(event).data(json.write(data)));
		}
		catch (IOException | IllegalStateException ex) {
			log.debug("SSE client went away: {}", ex.getMessage());
			open.set(false);
		}
	}

	public void error(Throwable ex) {
		send("error", Map.of("message", OllamaErrors.describe(ex)));
		complete();
	}

	public synchronized void complete() {
		if (open.compareAndSet(true, false)) {
			try {
				emitter.complete();
			}
			catch (IllegalStateException ignored) {
				// already completed
			}
		}
	}

}
