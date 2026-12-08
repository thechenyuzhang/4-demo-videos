package dev.lumen.review;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import dev.lumen.agent.Citation;
import dev.lumen.ai.Llm;
import dev.lumen.common.ApiException;
import dev.lumen.common.Ids;
import dev.lumen.common.Json;
import dev.lumen.common.SseStream;
import dev.lumen.dashboard.ActivityRepository;
import dev.lumen.library.Paper;
import dev.lumen.library.PaperRepository;
import dev.lumen.rag.Passage;
import dev.lumen.rag.Retriever;

/**
 * Literature review writer: gathers evidence per paper (RAG filtered by paper), then
 * streams a structured related-work section where [n] cites the n-th selected paper.
 * Emits the same trace events as the agent so the UI can show its steps.
 */
@Service
public class ReviewService {

	private static final Logger log = LoggerFactory.getLogger(ReviewService.class);

	private final PaperRepository papers;

	private final Retriever retriever;

	private final Llm llm;

	private final ReviewRepository reviews;

	private final ActivityRepository activity;

	private final Json json;

	private final ExecutorService workers;

	public ReviewService(PaperRepository papers, Retriever retriever, Llm llm, ReviewRepository reviews,
			ActivityRepository activity, Json json, ExecutorService lumenWorkers) {
		this.papers = papers;
		this.retriever = retriever;
		this.llm = llm;
		this.reviews = reviews;
		this.activity = activity;
		this.json = json;
		this.workers = lumenWorkers;
	}

	public SseEmitter generate(String topic, List<String> paperIds) {
		if (paperIds == null || paperIds.size() < 2) {
			throw ApiException.badRequest("请至少选择 2 篇论文");
		}
		List<Paper> selected = papers.findByIds(paperIds.subList(0, Math.min(8, paperIds.size())));
		if (selected.size() < 2) {
			throw ApiException.badRequest("所选论文不存在");
		}
		String theme = topic == null || topic.isBlank() ? "大语言模型相关研究" : topic.trim();
		SseStream sse = new SseStream(json);
		workers.submit(() -> {
			try {
				run(theme, selected, sse);
			}
			catch (Exception ex) {
				log.warn("Review failed: {}", ex.toString());
				sse.error(ex);
			}
		});
		return sse.emitter();
	}

	private void run(String topic, List<Paper> selected, SseStream sse) {
		long t0 = System.currentTimeMillis();
		sse.send("thinking", Map.of("step", 1, "status", "done", "text",
				"规划综述：围绕“" + topic + "”整理 " + selected.size() + " 篇论文，逐篇检索证据后按技术路线组织成文。"));
		List<Citation> citations = new ArrayList<>();
		StringBuilder material = new StringBuilder();
		int n = 1;
		for (Paper p : selected) {
			String callId = Ids.next("call");
			Map<String, Object> call = new LinkedHashMap<>();
			call.put("id", callId);
			call.put("step", 2);
			call.put("name", "search_library");
			call.put("label", "检索证据");
			call.put("arguments", Map.of("query", topic, "paper", p.displayName()));
			sse.send("tool_call", call);
			long s = System.currentTimeMillis();
			List<Passage> found = retriever.search(topic + " " + p.displayName(), 2, List.of(p.id()));
			Passage best = found.isEmpty() ? null : found.get(0);
			Citation c = new Citation(n, best == null ? null : best.chunkId(), p.id(), p.title(), p.shortName(),
					best == null ? 1 : best.page(), best == null ? clip(p.abstractText(), 600) : best.text(),
					best == null ? 0 : Math.round(best.score() * 1000) / 1000.0);
			citations.add(c);
			sse.send("citation", c);
			material.append("\n[").append(n).append("] 《").append(p.title()).append("》（").append(p.displayName())
				.append("，").append(p.year()).append("，").append(p.firstAuthorShort()).append("）\n摘要：")
				.append(clip(p.abstractText(), 520)).append('\n');
			for (Passage ev : found) {
				material.append("证据（第 ").append(ev.page()).append(" 页）：").append(clip(ev.text(), 360)).append('\n');
			}
			Map<String, Object> result = new LinkedHashMap<>();
			result.put("id", callId);
			result.put("name", "search_library");
			result.put("ok", true);
			result.put("durationMs", System.currentTimeMillis() - s);
			result.put("summary", "[" + n + "] " + p.displayName() + " · " + found.size() + " 段证据");
			sse.send("tool_result", result);
			n++;
		}
		sse.send("thinking", Map.of("step", 3, "status", "done", "text", "撰写结构化综述（引用编号对应所选论文）。"));
		String user = """
				综述主题：%s
				以下是 %d 篇论文的资料，方括号编号即引用编号：
				%s

				请撰写一篇结构化的中文“相关工作（Related Work）”综述，约 700-900 字，要求：
				1. 第一行是一级标题：# <基于主题的标题>
				2. 依次包含小节：## 研究背景、## 方法脉络（按技术路线分 2-3 个 ### 小主题）、## 对比与讨论（包含一个 Markdown 表格，列为：工作 | 核心思想 | 优势 | 局限）、## 未来方向
				3. 每次提到某篇工作，都在句末用 [编号] 引用，例如“……结合参数化与非参数化记忆 [2]。”表格的“工作”列写简称并带编号。
				4. 只使用提供的资料，不要编造文献、数据或编号。
				""".formatted(topic, selected.size(), material);
		String text = llm.stream("你是资深的学术写作者，擅长撰写严谨、有洞见的中文文献综述。", user, 1500, 0.3,
				t -> sse.send("token", Map.of("text", t)));
		String content = text.trim();
		String id = reviews.save(topic, selected.stream().map(Paper::id).toList(), content, citations);
		activity.log("review", topic, selected.size() + " 篇论文 · 综述生成", id);
		sse.send("done", Map.of("id", id, "elapsedMs", System.currentTimeMillis() - t0));
		sse.complete();
	}

	static String clip(String s, int max) {
		if (s == null) {
			return "";
		}
		String t = s.replaceAll("\\s+", " ").trim();
		return t.length() <= max ? t : t.substring(0, max) + "…";
	}

}
