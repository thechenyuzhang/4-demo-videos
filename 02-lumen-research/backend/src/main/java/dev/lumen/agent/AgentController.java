package dev.lumen.agent;

import java.util.List;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import org.springframework.ai.session.SessionService;

import dev.lumen.common.ApiException;

/**
 * Agent chat (SSE) and conversation history.
 */
@RestController
@RequestMapping("/api")
public class AgentController {

	private final AgentService agent;

	private final ConversationRepository conversations;

	private final SessionService sessions;

	public AgentController(AgentService agent, ConversationRepository conversations, SessionService sessions) {
		this.agent = agent;
		this.conversations = conversations;
		this.sessions = sessions;
	}

	public record ChatRequest(String conversationId, String message) {
	}

	@PostMapping(path = "/agent/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	SseEmitter chat(@RequestBody ChatRequest req) {
		return agent.chat(req.conversationId(), req.message());
	}

	@GetMapping("/agent/tools")
	List<String> tools() {
		return agent.toolNames();
	}

	@GetMapping("/conversations")
	List<ConversationRepository.Conversation> list() {
		return conversations.findAll();
	}

	public record ConversationDetail(ConversationRepository.Conversation conversation,
			List<ConversationRepository.ChatMessage> messages) {
	}

	@GetMapping("/conversations/{id}")
	ConversationDetail get(@PathVariable String id) {
		var conv = conversations.findById(id).orElseThrow(() -> ApiException.notFound("对话不存在"));
		return new ConversationDetail(conv, conversations.messages(id));
	}

	@DeleteMapping("/conversations/{id}")
	Map<String, Object> delete(@PathVariable String id) {
		if (!conversations.delete(id)) {
			throw ApiException.notFound("对话不存在");
		}
		if (sessions.findById(id) != null) {
			sessions.delete(id);
		}
		return Map.of("ok", true);
	}

}
