package dev.lumen.reader;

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
import dev.lumen.common.Json;
import dev.lumen.common.SseStream;
import dev.lumen.dashboard.ActivityRepository;
import dev.lumen.library.Paper;
import dev.lumen.library.PaperRepository;
import dev.lumen.rag.ChunkStore;
import dev.lumen.rag.Passage;
import dev.lumen.rag.Retriever;

/**
 * The reader's AI side panel: structured summary, "explain selection", and Q&amp;A
 * scoped to one paper (RAG filtered by paper id). All responses stream over SSE.
 */
@Service
public class ReaderService {

	private static final Logger log = LoggerFactory.getLogger(ReaderService.class);

	private final PaperRepository papers;

	private final Retriever retriever;

	private final ChunkStore chunks;

	private final Llm llm;

	private final Json json;

	private final ActivityRepository activity;

	private final ExecutorService workers;

	public ReaderService(PaperRepository papers, Retriever retriever, ChunkStore chunks, Llm llm, Json json,
			ActivityRepository activity, ExecutorService lumenWorkers) {
		this.papers = papers;
		this.retriever = retriever;
		this.chunks = chunks;
		this.llm = llm;
		this.json = json;
		this.activity = activity;
		this.workers = lumenWorkers;
	}

	public SseEmitter summary(String paperId, boolean regenerate) {
		Paper paper = paper(paperId);
		return stream(sse -> {
			if (!regenerate) {
				String cached = papers.summary(paperId).orElse(null);
				if (cached != null && !cached.isBlank()) {
					sse.send("token", Map.of("text", cached));
					sse.send("done", Map.of("cached", true));
					return;
				}
			}
			StringBuilder context = new StringBuilder();
			for (String c : summaryContext(paper)) {
				context.append("\n---\n").append(c);
			}
			String user = """
					论文：《%s》（%s）
					摘要：%s

					正文节选：%s

					请用中文为这篇论文写一份结构化速读摘要，严格使用以下 Markdown 结构（不要输出其它标题）：

					### TL;DR
					一句话概括（不超过 60 字）

					### 主要贡献
					- 3 条，每条一句

					### 方法
					2-4 个要点，可用 $...$ 写关键公式

					### 实验
					- 2-3 条：数据集 / 指标 / 关键结果数字

					### 局限
					- 2 条；若原文未明确说明，可基于方法合理推断并标注“（推断）”
					""".formatted(paper.title(), paper.year(), clip(paper.abstractText(), 1200), context);
			String text = llm.stream("你是严谨的科研助理，擅长快速提炼论文要点。只依据给定材料作答。", user, 800, 0.2,
					t -> sse.send("token", Map.of("text", t)));
			papers.saveSummary(paperId, text.trim());
			activity.log("summary", paper.title(), "生成结构化摘要", paperId);
			sse.send("done", Map.of("cached", false));
		});
	}

	public SseEmitter explain(String paperId, String selection, Integer page) {
		Paper paper = paper(paperId);
		if (selection == null || selection.isBlank()) {
			throw ApiException.badRequest("请先在 PDF 中选中一段文字");
		}
		String sel = clip(selection, 1200);
		return stream(sse -> {
			List<Passage> around = retriever.search(sel, 1, List.of(paperId));
			String ctx = around.isEmpty() ? "" : around.get(0).text();
			String user = """
					论文《%s》%s中被选中的一段内容：
					> %s

					相关上下文：%s

					请用通俗、准确的中文解释这段内容，分三段：**一句话概括**它在讲什么；**关键术语**逐条解释其中的术语或公式符号（行内公式写成 $\\Delta W = BA$ 这种形式，$ 与公式之间不要留空格）；**在论文中的作用**。总长度不超过 250 字。
					""".formatted(paper.title(), page == null ? "" : "第 " + page + " 页", sel, clip(ctx, 1200));
			llm.stream("你是耐心的科研导师，善于把复杂概念讲清楚。", user, 520, 0.3, t -> sse.send("token", Map.of("text", t)));
			sse.send("done", Map.of());
		});
	}

	public SseEmitter ask(String paperId, String question) {
		Paper paper = paper(paperId);
		if (question == null || question.isBlank()) {
			throw ApiException.badRequest("请输入问题");
		}
		return stream(sse -> {
			List<Passage> found = retriever.search(question, 5, List.of(paperId));
			StringBuilder ctx = new StringBuilder();
			int n = 1;
			for (Passage p : found) {
				Citation c = new Citation(n, p.chunkId(), p.paperId(), p.paperTitle(), paper.shortName(), p.page(), p.text(),
						Math.round(p.score() * 1000) / 1000.0);
				sse.send("citation", c);
				ctx.append("\n[").append(n).append("] 第 ").append(p.page()).append(" 页：").append(clip(p.text(), 700)).append('\n');
				n++;
			}
			String user = """
					论文：《%s》
					检索到的原文片段：%s

					问题：%s

					请只依据以上片段用中文回答（150-300 字），在句末用 [编号] 标注引用；若片段不足以回答，请如实说明。
					""".formatted(paper.title(), ctx.isEmpty() ? "（无）" : ctx, question);
			llm.stream("你是严谨的科研助理，回答必须有原文依据。", user, 650, 0.2, t -> sse.send("token", Map.of("text", t)));
			sse.send("done", Map.of("citations", found.size()));
		});
	}

	private List<String> summaryContext(Paper paper) {
		Map<String, String> picked = new LinkedHashMap<>();
		List<ChunkStore.Chunk> all = chunks.chunksOf(paper.id());
		all.stream().limit(2).forEach(c -> picked.put(c.id(), clip(c.text(), 900)));
		String[] probes = { "proposed method model architecture approach", "experiments results evaluation benchmark",
				"limitations conclusion future work" };
		int[] ks = { 2, 2, 1 };
		for (int i = 0; i < probes.length; i++) {
			for (Passage p : retriever.search(probes[i], ks[i] + 1, List.of(paper.id()))) {
				if (picked.size() >= 7) {
					break;
				}
				picked.putIfAbsent(p.chunkId(), "（第 " + p.page() + " 页）" + clip(p.text(), 900));
			}
		}
		return new ArrayList<>(picked.values());
	}

	private Paper paper(String id) {
		return papers.findById(id).orElseThrow(() -> ApiException.notFound("论文不存在"));
	}

	private SseEmitter stream(java.util.function.Consumer<SseStream> body) {
		SseStream sse = new SseStream(json);
		workers.submit(() -> {
			try {
				body.accept(sse);
				sse.complete();
			}
			catch (Exception ex) {
				log.warn("Reader stream failed: {}", ex.toString());
				sse.error(ex);
			}
		});
		return sse.emitter();
	}

	static String clip(String s, int max) {
		if (s == null) {
			return "";
		}
		String t = s.replaceAll("\\s+", " ").trim();
		return t.length() <= max ? t : t.substring(0, max) + "…";
	}

}
