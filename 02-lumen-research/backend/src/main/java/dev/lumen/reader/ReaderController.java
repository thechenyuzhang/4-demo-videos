package dev.lumen.reader;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Reader side-panel endpoints (SSE).
 */
@RestController
@RequestMapping("/api/papers/{id}")
public class ReaderController {

	private final ReaderService reader;

	public ReaderController(ReaderService reader) {
		this.reader = reader;
	}

	public record ExplainRequest(String text, Integer page) {
	}

	public record AskRequest(String question) {
	}

	@PostMapping(path = "/summary", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	SseEmitter summary(@PathVariable String id, @RequestParam(defaultValue = "false") boolean regenerate) {
		return reader.summary(id, regenerate);
	}

	@PostMapping(path = "/explain", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	SseEmitter explain(@PathVariable String id, @RequestBody ExplainRequest req) {
		return reader.explain(id, req.text(), req.page());
	}

	@PostMapping(path = "/ask", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	SseEmitter ask(@PathVariable String id, @RequestBody AskRequest req) {
		return reader.ask(id, req.question());
	}

}
