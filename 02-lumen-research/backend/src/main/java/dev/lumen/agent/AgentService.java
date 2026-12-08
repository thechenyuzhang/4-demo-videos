package dev.lumen.agent;

import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.AdvisorParams;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.MessageType;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.ToolResponseMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.model.ToolContext;
import org.springframework.ai.ollama.api.OllamaChatOptions;
import org.springframework.ai.session.CreateSessionRequest;
import org.springframework.ai.session.SessionService;
import org.springframework.ai.session.compaction.TurnCountTrigger;
import org.springframework.ai.session.compaction.WindowCompactionStrategy;
import org.springframework.ai.support.ToolCallbacks;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.execution.ToolExecutionException;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import tools.jackson.databind.JsonNode;

import dev.lumen.common.ApiException;
import dev.lumen.common.Ids;
import dev.lumen.common.Json;
import dev.lumen.common.OllamaErrors;
import dev.lumen.common.SseStream;
import dev.lumen.config.LumenProperties;
import dev.lumen.dashboard.ActivityRepository;
import dev.lumen.library.Paper;
import dev.lumen.library.PaperRepository;

/**
 * The research agent: a ReAct loop run by hand on top of Spring AI. The model (via
 * {@link ChatClient}, tool-calling advisor disabled) proposes tool calls; this service
 * executes each {@code @Tool} callback itself, times it and streams the whole trace over
 * SSE ({@code thinking → tool_call → tool_result → token/citation → done}).
 */
@Service
public class AgentService {

	private static final Logger log = LoggerFactory.getLogger(AgentService.class);

	static final Map<String, String> TOOL_LABELS = Map.of("search_library", "检索文献库", "search_arxiv", "检索 arXiv",
			"import_paper", "导入论文", "get_paper_details", "查看论文详情", "compare_papers", "对比论文", "save_note", "保存笔记",
			"generate_bibtex", "生成 BibTeX");

	private static final Pattern THOUGHT_PREFIX = Pattern.compile("^\\s*(Thought|思考|思路)\\s*[:：]\\s*", Pattern.CASE_INSENSITIVE);

	private static final Pattern CITE_MARK = Pattern.compile("\\s?\\[(\\d+)(\\s*[,，]\\s*\\d+)*]");

	private final ChatClient chat;

	private final ResearchTools tools;

	private final ConversationRepository conversations;

	private final PaperRepository papers;

	private final SessionService sessions;

	private final ActivityRepository activity;

	private final LumenProperties props;

	private final Json json;

	private final ExecutorService workers;

	private final ToolCallback[] callbacks;

	private final Map<String, ToolCallback> callbackByName;

	public AgentService(ChatClient chat, ResearchTools tools, ConversationRepository conversations,
			PaperRepository papers, SessionService sessions, ActivityRepository activity, LumenProperties props,
			Json json, ExecutorService lumenWorkers) {
		this.chat = chat;
		this.tools = tools;
		this.conversations = conversations;
		this.papers = papers;
		this.sessions = sessions;
		this.activity = activity;
		this.props = props;
		this.json = json;
		this.workers = lumenWorkers;
		this.callbacks = ToolCallbacks.from(tools);
		this.callbackByName = Arrays.stream(callbacks)
			.collect(Collectors.toMap(c -> c.getToolDefinition().name(), c -> c, (a, b) -> a, LinkedHashMap::new));
	}

	private static final Map<String, String> REQUIRED_ACTIONS = Map.of("save_note", "把结论保存为研究笔记",
			"search_arxiv", "到 arXiv 检索论文", "import_paper", "把论文导入文献库", "generate_bibtex", "生成 BibTeX 引用");

	private static final Pattern WANTS_NOTE = Pattern.compile("(保存|存为|存成|记录|写入|整理|记)[^。！？?]{0,8}笔记|笔记[^。！？?]{0,4}(保存|记录)");

	private static final Pattern WANTS_ARXIV = Pattern.compile("(?i)arxiv[^。！？?]{0,12}(搜索|检索|查找|找)|(搜索|检索|查找|找)[^。！？?]{0,12}arxiv");

	private static final Pattern WANTS_IMPORT = Pattern.compile("导入|加入文献库|添加到文献库|收录");

	private static final Pattern WANTS_BIBTEX = Pattern.compile("(?i)bibtex|引用条目");

	/** The first tool the user explicitly asked for that has not been called yet, or null. */
	static String missingTool(String message, Set<String> used) {
		if (WANTS_ARXIV.matcher(message).find() && !used.contains("search_arxiv") && !used.contains("import_paper")) {
			return "search_arxiv";
		}
		if (WANTS_IMPORT.matcher(message).find() && !used.contains("import_paper")) {
			return "import_paper";
		}
		if (WANTS_BIBTEX.matcher(message).find() && !used.contains("generate_bibtex")) {
			return "generate_bibtex";
		}
		if (WANTS_NOTE.matcher(message).find() && !used.contains("save_note")) {
			return "save_note";
		}
		return null;
	}

	/** A readable plan line for a tool call, used when the model calls tools without a "Thought:" line. */
	String describeCall(AssistantMessage.ToolCall call) {
		JsonNode a;
		try {
			a = json.tree(call.arguments() == null || call.arguments().isBlank() ? "{}" : call.arguments());
		}
		catch (RuntimeException ex) {
			a = json.tree("{}");
		}
		String query = a.path("query").asString("");
		String paper = paperName(a.path("paper").asString(""));
		return switch (call.name()) {
			case "search_library" -> "在文献库中检索「" + query + "」" + (paper.isEmpty() ? "" : "（限定《" + paper + "》）")
					+ "，寻找可引用的原文证据";
			case "search_arxiv" -> "到 arXiv 检索「" + query + "」，寻找文献库之外的相关论文";
			case "import_paper" -> "把 arXiv:" + a.path("arxivId").asString("") + " 导入文献库，以便检索与引用";
			case "get_paper_details" -> "查看《" + paper + "》的元数据、摘要与关键概念";
			case "compare_papers" -> "并列检索 " + names(a.path("papersToCompare")) + " 在「"
					+ a.path("aspect").asString("核心方法") + "」方面的证据，便于逐项对比";
			case "save_note" -> "把结论整理为笔记《" + a.path("title").asString("研究笔记") + "》";
			case "generate_bibtex" -> "为 " + names(a.path("papersToCite")) + " 生成 BibTeX 引用条目";
			default -> "调用 " + TOOL_LABELS.getOrDefault(call.name(), call.name());
		};
	}

	private String names(JsonNode arr) {
		List<String> out = new ArrayList<>();
		if (arr.isArray()) {
			arr.forEach(n -> out.add(paperName(n.asString(""))));
		}
		else if (!arr.asString("").isBlank()) {
			for (String ref : arr.asString("").split("[,，、]")) {
				out.add(paperName(ref.trim()));
			}
		}
		return out.isEmpty() ? "所选论文" : String.join("、", out);
	}

	private String paperName(String ref) {
		if (ref == null || ref.isBlank()) {
			return "";
		}
		return papers.resolve(ref).map(Paper::displayName).orElse(ref);
	}

	public List<String> toolNames() {
		return new ArrayList<>(callbackByName.keySet());
	}

	public SseEmitter chat(String conversationId, String message) {
		if (message == null || message.isBlank()) {
			throw ApiException.badRequest("请输入问题");
		}
		SseStream sse = new SseStream(json);
		workers.submit(() -> {
			try {
				run(conversationId, message.trim(), sse);
			}
			catch (Exception ex) {
				log.warn("Agent run failed", ex);
				sse.error(ex);
			}
		});
		return sse.emitter();
	}

	/** Runs one turn synchronously; also used by the seeder to record a real conversation. */
	public String run(String conversationId, String message, SseStream sse) {
		long started = System.currentTimeMillis();
		ConversationRepository.Conversation conv = conversationId == null || conversationId.isBlank()
				? conversations.create(titleOf(message), null)
				: conversations.findById(conversationId).orElseGet(() -> conversations.create(titleOf(message), null));
		sse.send("conversation", Map.of("id", conv.id(), "title", conv.title()));
		sessions.findOrCreate(CreateSessionRequest.builder().id(conv.id()).build());

		AgentRun run = new AgentRun(conv.id(), sse);
		List<Message> messages = new ArrayList<>();
		messages.add(new SystemMessage(systemPrompt()));
		messages.addAll(history(conv.id()));
		messages.add(new UserMessage(message));
		conversations.addMessage(conv.id(), "user", message, null, null, null, null);

		Map<String, String> resultCache = new HashMap<>();
		Set<String> usedTools = new HashSet<>();
		String answer = "";
		String draft = null;
		int nudges = 0;
		int maxSteps = Math.max(2, props.agent().maxSteps());
		for (int step = 1; step <= maxSteps; step++) {
			boolean allowTools = step < maxSteps;
			sse.send("thinking", Map.of("step", step, "status", "start"));
			StepResult r = streamStep(messages, allowTools, step, sse);
			if (r.calls().isEmpty()) {
				// Small models sometimes answer before doing what the user explicitly asked for
				// (save a note, import, BibTeX). Nudge once per missing action instead of failing silently.
				String missing = step < maxSteps - 1 && nudges < 2 ? missingTool(message, usedTools) : null;
				if (missing != null) {
					nudges++;
					if (draft == null && r.text().trim().length() > 80) {
						draft = r.text();
					}
					String note = "回答已草拟；用户还要求" + REQUIRED_ACTIONS.get(missing) + "，继续调用 " + missing + "。";
					sse.send("thinking", Map.of("step", step, "status", "done", "text", note));
					run.trace(Map.of("type", "thought", "step", step, "text", note));
					messages.add(new AssistantMessage(r.text()));
					messages.add(new UserMessage("（系统提示：用户要求" + REQUIRED_ACTIONS.get(missing) + "，你还没有做。请立即调用 "
							+ missing + " 工具完成这一步，然后用一两句话告知结果，不要重复前面的内容。）"));
					continue;
				}
				answer = r.text();
				sse.send("thinking", Map.of("step", step, "status", "answer"));
				run.trace(Map.of("type", "answer", "step", step));
				break;
			}
			r.calls().forEach(c -> usedTools.add(c.name()));
			String thought = THOUGHT_PREFIX.matcher(r.text().trim()).replaceFirst("").trim();
			if (thought.isEmpty()) {
				thought = (step > 1 ? "根据上一步的结果，" : "") + r.calls().stream().map(this::describeCall)
					.collect(Collectors.joining("；")) + "。";
			}
			sse.send("thinking", Map.of("step", step, "status", "done", "text", thought));
			run.trace(Map.of("type", "thought", "step", step, "text", thought));
			messages.add(AssistantMessage.builder().content(r.text()).toolCalls(r.calls()).build());
			List<ToolResponseMessage.ToolResponse> responses = new ArrayList<>();
			for (AssistantMessage.ToolCall call : r.calls()) {
				responses.add(execute(call, run, step, sse, resultCache));
			}
			messages.add(ToolResponseMessage.builder().responses(responses).build());
			if (step == maxSteps - 1) {
				messages.add(new UserMessage("（系统提示：工具调用次数已用完，请基于以上信息直接给出最终回答。）"));
			}
		}

		String finalAnswer = cleanAnswer(answer);
		if (draft != null) {
			String first = cleanAnswer(draft);
			finalAnswer = finalAnswer.length() > first.length() * 0.6 ? finalAnswer
					: (first + (finalAnswer.isBlank() ? "" : "\n\n" + finalAnswer)).trim();
		}
		if (finalAnswer.isBlank()) {
			finalAnswer = "抱歉，这次没有得到有效的回答，请换个问法再试一次。";
		}
		long elapsed = System.currentTimeMillis() - started;
		List<Citation> citations = run.citations();
		String messageId = conversations.addMessage(conv.id(), "assistant", finalAnswer, run.trace(), citations, elapsed,
				null);
		conversations.touch(conv.id());
		remember(conv.id(), message, finalAnswer);
		if (conv.messageCount() == 0) {
			activity.log("chat", conv.title(), "研究助理对话 · " + run.trace().stream().filter(t -> "tool".equals(t.get("type"))).count() + " 次工具调用", conv.id());
		}
		sse.send("done", Map.of("messageId", messageId, "conversationId", conv.id(), "answer", finalAnswer,
				"elapsedMs", elapsed, "citations", citations.size()));
		sse.complete();
		return finalAnswer;
	}

	record StepResult(String text, List<AssistantMessage.ToolCall> calls) {
	}

	private StepResult streamStep(List<Message> messages, boolean allowTools, int step, SseStream sse) {
		StringBuilder text = new StringBuilder();
		List<AssistantMessage.ToolCall> calls = new ArrayList<>();
		ChatClient.ChatClientRequestSpec spec = chat.prompt()
			.messages(messages)
			.options(OllamaChatOptions.builder().temperature(0.3).numPredict(props.agent().numPredict()))
			.advisors(AdvisorParams.toolCallingAdvisorAutoRegister(false));
		if (allowTools) {
			spec = spec.tools((Object[]) callbacks);
		}
		spec.stream().chatResponse().doOnNext(resp -> {
			for (Generation g : resp.getResults()) {
				AssistantMessage out = g.getOutput();
				String delta = out.getText();
				if (delta != null && !delta.isEmpty()) {
					text.append(delta);
					sse.send("token", Map.of("step", step, "text", delta));
				}
				if (out.hasToolCalls()) {
					calls.addAll(out.getToolCalls());
				}
			}
		}).blockLast(Duration.ofMinutes(4));
		if (calls.isEmpty() && allowTools) {
			ToolCallRepair.Repaired repaired = ToolCallRepair.repair(text.toString(), json, toolNames());
			if (!repaired.calls().isEmpty()) {
				log.info("Recovered {} tool call(s) printed as text", repaired.calls().size());
				return new StepResult(repaired.text(), repaired.calls());
			}
		}
		return new StepResult(text.toString(), calls);
	}

	private ToolResponseMessage.ToolResponse execute(AssistantMessage.ToolCall call, AgentRun run, int step,
			SseStream sse, Map<String, String> cache) {
		String callId = call.id() == null || call.id().isBlank() ? Ids.next("call") : call.id();
		String name = call.name() == null ? "" : call.name().trim();
		String argJson = call.arguments() == null || call.arguments().isBlank() ? "{}" : call.arguments();
		Object args = parseArgs(argJson);
		run.beginCall(callId);
		Map<String, Object> callEvent = new LinkedHashMap<>();
		callEvent.put("id", callId);
		callEvent.put("step", step);
		callEvent.put("name", name);
		callEvent.put("label", TOOL_LABELS.getOrDefault(name, name));
		callEvent.put("arguments", args);
		sse.send("tool_call", callEvent);

		long t0 = System.currentTimeMillis();
		boolean ok = true;
		String result;
		String cacheKey = name + "|" + json.write(args);
		ToolCallback callback = callbackByName.get(name);
		if (callback == null) {
			ok = false;
			result = "错误：不存在名为“" + name + "”的工具。可用工具：" + String.join("、", callbackByName.keySet()) + "。";
		}
		else if (cache.containsKey(cacheKey)) {
			result = cache.get(cacheKey) + "\n\n（注意：这是一次重复调用，结果与之前相同。请不要再重复调用，直接基于已有信息作答。）";
			run.report("重复调用 · 复用上次结果", null);
		}
		else {
			try {
				result = callback.call(argJson, new ToolContext(Map.of(AgentRun.CONTEXT_KEY, run)));
				cache.put(cacheKey, result);
			}
			catch (ToolExecutionException ex) {
				ok = false;
				Throwable cause = ex.getCause() == null ? ex : ex.getCause();
				String reason = cause instanceof IllegalArgumentException ? cause.getMessage() : OllamaErrors.describe(cause);
				result = "工具调用失败：" + reason + "。请检查参数（参数 schema 见工具定义）后重试，或换一种方式。";
			}
			catch (RuntimeException ex) {
				ok = false;
				result = "工具调用失败：" + OllamaErrors.describe(ex) + "。";
			}
		}
		long ms = System.currentTimeMillis() - t0;
		AgentRun.ToolReport report = run.takeReport();
		String summary = report != null ? report.summary() : (ok ? "完成" : ResearchTools.clip(result, 80));
		Map<String, Object> resultEvent = new LinkedHashMap<>();
		resultEvent.put("id", callId);
		resultEvent.put("name", name);
		resultEvent.put("ok", ok);
		resultEvent.put("durationMs", ms);
		resultEvent.put("summary", summary);
		resultEvent.put("preview", report == null ? null : report.preview());
		resultEvent.put("output", ResearchTools.clip(result, 1500));
		sse.send("tool_result", resultEvent);

		Map<String, Object> traceStep = new LinkedHashMap<>(callEvent);
		traceStep.put("type", "tool");
		traceStep.putAll(resultEvent);
		traceStep.put("progress", run.progressOf(callId));
		run.trace(traceStep);
		log.info("tool {} ({} ms, ok={}) {}", name, ms, ok, ResearchTools.clip(argJson, 160));
		return new ToolResponseMessage.ToolResponse(callId, name, result);
	}

	private Object parseArgs(String argJson) {
		try {
			return json.read(argJson, Object.class);
		}
		catch (RuntimeException ex) {
			return Map.of("raw", argJson);
		}
	}

	private String systemPrompt() {
		List<Paper> all = papers.findAll();
		String catalog = all.stream()
			.limit(40)
			.map(p -> "- " + p.id() + " · " + p.displayName() + " · " + p.title() + "（" + p.year() + "）")
			.collect(Collectors.joining("\n"));
		return """
				你是「求索 Lumen」，一名严谨、可靠的 AI 科研助理，服务于用户的本地文献库。今天是 %s。

				## 文献库（共 %d 篇，paperId · 简称 · 标题）
				%s

				## 工作方式（ReAct）
				1. 需要调用工具时，先输出一行 “Thought: ……” 用中文简述思路，然后发起工具调用。
				2. 凡是涉及文献库中论文内容（方法、公式、实验、结论）的问题，必须先调用 search_library 检索原文再作答，不要凭记忆编造。检索语句用英文关键词效果更好。
				3. 寻找文献库之外的新论文用 search_arxiv；用户要求“导入 / 加入文献库”时用 import_paper（参数为 arXiv ID）。
				4. 对比两篇及以上论文用 compare_papers；查看某篇论文的元信息用 get_paper_details；用户要求记录、保存为笔记时用 save_note（content 写完整的 Markdown 正文）；需要引用条目时用 generate_bibtex。
				5. 一般 1-3 次工具调用即可，信息足够就立即作答，不要重复调用同一工具。

				## 回答要求
				- 使用简体中文和 Markdown：先用一句话给出结论，再用 2-4 个要点或小标题展开，必要时给出公式或表格；篇幅 200-400 字（用户要求时可更长）。
				- 引用检索到的原文时，在句末用方括号编号标注，如 “……使用缩放点积注意力 [1]。” 编号只能来自本轮工具结果，不得编造编号或文献。
				- 数学公式使用 $...$（行内）或 $$...$$（独立）。
				- 最终回答直接给出内容，不要以 “Thought” 开头。
				""".formatted(LocalDate.now(), all.size(), catalog.isBlank() ? "（文献库为空）" : catalog);
	}

	private List<Message> history(String conversationId) {
		try {
			List<Message> active = sessions.getActiveMessages(conversationId)
				.stream()
				.filter(m -> m.getMessageType() == MessageType.USER || m.getMessageType() == MessageType.ASSISTANT)
				.toList();
			return active.size() <= 8 ? active : active.subList(active.size() - 8, active.size());
		}
		catch (RuntimeException ex) {
			log.warn("Could not load session history: {}", ex.getMessage());
			return List.of();
		}
	}

	private void remember(String conversationId, String question, String answer) {
		try {
			sessions.appendMessage(conversationId, new UserMessage(question));
			String plain = CITE_MARK.matcher(answer).replaceAll("");
			sessions.appendMessage(conversationId, new AssistantMessage(plain.length() > 1500 ? plain.substring(0, 1500) + "…" : plain));
			sessions.compact(conversationId, new TurnCountTrigger(6), WindowCompactionStrategy.builder().lastTurns(4).build());
		}
		catch (RuntimeException ex) {
			log.warn("Could not update session memory: {}", ex.getMessage());
		}
	}

	static String cleanAnswer(String raw) {
		String s = raw == null ? "" : raw.trim();
		s = s.replaceAll("(?s)<tool_call>.*?</tool_call>", "").trim();
		// Drop a leading ReAct "Thought:" paragraph if the model kept it in the final answer.
		if (THOUGHT_PREFIX.matcher(s).lookingAt()) {
			int cut = s.indexOf("\n\n");
			s = cut > 0 ? s.substring(cut).trim() : THOUGHT_PREFIX.matcher(s).replaceFirst("");
		}
		return s.trim();
	}

	static String titleOf(String message) {
		String t = message.replaceAll("\\s+", " ").trim();
		return t.length() <= 30 ? t : t.substring(0, 30) + "…";
	}

}
