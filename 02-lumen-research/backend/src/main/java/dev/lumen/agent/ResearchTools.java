package dev.lumen.agent;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.ai.chat.model.ToolContext;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;

import dev.lumen.dashboard.ActivityRepository;
import dev.lumen.library.ArxivClient;
import dev.lumen.library.ArxivEntry;
import dev.lumen.library.ArxivIds;
import dev.lumen.library.Bibtex;
import dev.lumen.library.ImportJob;
import dev.lumen.library.ImportService;
import dev.lumen.library.Paper;
import dev.lumen.library.PaperRepository;
import dev.lumen.notes.Note;
import dev.lumen.notes.NoteRepository;
import dev.lumen.rag.Passage;
import dev.lumen.rag.Retriever;

/**
 * The agent's tools. Each is a Spring AI {@code @Tool}; the model calls them through
 * native tool calling and the agent loop executes them itself (user-controlled tool
 * execution) so every call can be traced. Results are compact Chinese text with
 * citation numbers; arguments are validated leniently because a 4B model is driving.
 */
@Component
public class ResearchTools {

	private static final int PASSAGE_CHARS = 520;

	private final Retriever retriever;

	private final PaperRepository papers;

	private final ArxivClient arxiv;

	private final ImportService imports;

	private final NoteRepository notes;

	private final ActivityRepository activity;

	public ResearchTools(Retriever retriever, PaperRepository papers, ArxivClient arxiv, ImportService imports,
			NoteRepository notes, ActivityRepository activity) {
		this.retriever = retriever;
		this.papers = papers;
		this.arxiv = arxiv;
		this.imports = imports;
		this.notes = notes;
		this.activity = activity;
	}

	@Tool(name = "search_library", description = "在用户的本地文献库中做语义检索（RAG），返回带编号的原文片段（论文标题+页码）。回答文献库内论文内容相关的问题前必须先调用。",
			resultConverter = PlainTextResult.class)
	public String searchLibrary(@ToolParam(description = "检索语句，建议使用英文关键词，如 multi-head attention benefits") String query,
			@ToolParam(description = "可选：只在某篇论文中检索，填 paperId 或论文简称", required = false) String paper,
			@ToolParam(description = "返回片段数，3-6，默认 5", required = false) Integer limit, ToolContext ctx) {
		AgentRun run = run(ctx);
		if (query == null || query.isBlank()) {
			throw new IllegalArgumentException("query 不能为空");
		}
		List<String> filter = List.of();
		String scope = "全部文献";
		if (paper != null && !paper.isBlank()) {
			Optional<Paper> p = papers.resolve(paper);
			if (p.isEmpty()) {
				return "找不到论文“" + paper + "”。文献库中的论文：\n" + catalog() + "\n请改用正确的 paperId，或去掉 paper 参数。";
			}
			filter = List.of(p.get().id());
			scope = p.get().displayName();
		}
		int k = limit == null ? 5 : Math.max(3, Math.min(6, limit));
		List<Passage> found = retriever.search(query, k, filter);
		if (found.isEmpty()) {
			run.report("未找到相关原文", List.of());
			return "没有在文献库中找到与“" + query + "”相关的内容。可以换用英文关键词重试，或用 search_arxiv 查找新论文。";
		}
		Map<String, String> shortNames = shortNames();
		StringBuilder sb = new StringBuilder("检索到 " + found.size() + " 段相关原文（回答时请在句末用方括号编号引用，如 [1]）：\n");
		List<Map<String, Object>> preview = new ArrayList<>();
		for (Passage p : found) {
			Citation c = run.cite(p, shortNames.get(p.paperId()));
			sb.append("\n[").append(c.n()).append("] 《").append(p.paperTitle()).append("》第 ").append(p.page()).append(" 页：\n")
				.append(clip(p.text(), PASSAGE_CHARS)).append('\n');
			preview.add(Map.of("n", c.n(), "paperId", p.paperId(), "title", label(p.paperTitle(), shortNames.get(p.paperId())),
					"page", p.page(), "score", c.score()));
		}
		long distinct = found.stream().map(Passage::paperId).distinct().count();
		run.report(found.size() + " 段原文 · " + distinct + " 篇论文 · " + scope, preview);
		return sb.toString();
	}

	@Tool(name = "search_arxiv", description = "在 arXiv 上实时检索论文（标题、作者、年份、摘要）。用于寻找文献库中没有的新论文。",
			resultConverter = PlainTextResult.class)
	public String searchArxiv(@ToolParam(description = "英文检索关键词，如 self-consistency chain of thought") String query,
			@ToolParam(description = "返回条数，1-5，默认 5", required = false) Integer limit, ToolContext ctx) {
		AgentRun run = run(ctx);
		if (query == null || query.isBlank()) {
			throw new IllegalArgumentException("query 不能为空");
		}
		int k = limit == null ? 5 : Math.max(1, Math.min(5, limit));
		run.progress("请求 export.arxiv.org（遵守 3 秒间隔）");
		List<ArxivEntry> entries = arxiv.search(query, k);
		Set<String> inLibrary = papers.findAll().stream().map(Paper::arxivId).filter(a -> a != null).collect(Collectors.toSet());
		if (entries.isEmpty()) {
			run.report("arXiv 无结果", List.of());
			return "arXiv 上没有找到与“" + query + "”匹配的论文，请换个关键词。";
		}
		StringBuilder sb = new StringBuilder("arXiv 检索“" + query + "”的前 " + entries.size() + " 条结果：\n");
		List<Map<String, Object>> preview = new ArrayList<>();
		int i = 1;
		for (ArxivEntry e : entries) {
			boolean has = inLibrary.contains(e.arxivId());
			sb.append('\n').append(i++).append(". [").append(e.arxivId()).append("] ").append(e.title()).append("（")
				.append(authorsShort(e.authors())).append(", ").append(e.year()).append("）")
				.append(has ? " ✓ 已在文献库" : "").append("\n   摘要：").append(clip(e.summary(), 240)).append('\n');
			preview.add(Map.of("arxivId", e.arxivId(), "title", e.title(), "authors", authorsShort(e.authors()), "year",
					e.year() == null ? "" : e.year(), "inLibrary", has));
		}
		sb.append("\n如需把某篇加入文献库，请调用 import_paper 并传入 arXiv ID。");
		run.report(entries.size() + " 条 arXiv 结果", preview);
		return sb.toString();
	}

	@Tool(name = "import_paper", description = "把一篇 arXiv 论文导入文献库：下载 PDF → 解析 → 切块 → 向量化 → 入库。导入后即可用 search_library 检索其内容。",
			resultConverter = PlainTextResult.class)
	public String importPaper(@ToolParam(description = "arXiv ID，例如 2203.11171（也接受 arXiv 链接）") String arxivId,
			ToolContext ctx) {
		AgentRun run = run(ctx);
		String id = ArxivIds.extract(arxivId);
		if (id == null) {
			throw new IllegalArgumentException("无法识别 arXiv ID“" + arxivId + "”，格式应类似 2203.11171");
		}
		Optional<Paper> existing = papers.findByArxivId(id);
		if (existing.isPresent()) {
			Paper p = existing.get();
			run.report("已在文献库中", Map.of("paperId", p.id(), "title", p.title(), "chunks", p.chunkCount(), "pages",
					p.pageCount(), "existing", true));
			return "《" + p.title() + "》已在文献库中（paperId=" + p.id() + "，" + p.chunkCount() + " 个片段），可直接用 search_library 检索。";
		}
		Set<String> announced = new LinkedHashSet<>();
		Paper p = imports.importArxivNow(id, view -> {
			for (ImportJob.Stage s : view.stages()) {
				String line = s.label() + (s.detail() == null ? "" : " · " + s.detail());
				if (("active".equals(s.status()) || "done".equals(s.status())) && announced.add(s.key() + s.status() + s.detail())) {
					run.progress(line);
				}
			}
		});
		run.emit("paper", Map.of("id", p.id(), "title", p.title()));
		run.report("导入成功 · " + p.pageCount() + " 页 · " + p.chunkCount() + " 个片段",
				Map.of("paperId", p.id(), "title", p.title(), "chunks", p.chunkCount(), "pages", p.pageCount(), "existing", false));
		return "已导入《" + p.title() + "》（" + p.year() + "，arXiv:" + p.arxivId() + "）：" + p.pageCount() + " 页，"
				+ p.chunkCount() + " 个片段，paperId=" + p.id() + "。一句话概括：" + nullToDash(p.tldr())
				+ "\n现在可以用 search_library（paper=" + p.id() + "）检索它的内容。";
	}

	@Tool(name = "get_paper_details", description = "查看文献库中某篇论文的元数据：标题、作者、年份、摘要、关键概念、一句话概括、片段数。",
			resultConverter = PlainTextResult.class)
	public String getPaperDetails(@ToolParam(description = "paperId、arXiv ID、简称（如 LoRA）或标题") String paper,
			ToolContext ctx) {
		AgentRun run = run(ctx);
		Optional<Paper> found = papers.resolve(paper);
		if (found.isEmpty()) {
			run.report("未找到论文", List.of());
			return "文献库中找不到“" + paper + "”。现有论文：\n" + catalog();
		}
		Paper p = found.get();
		String concepts = p.concepts().stream().map(c -> c.name() + (c.nameZh() == null ? "" : "（" + c.nameZh() + "）"))
			.collect(Collectors.joining("、"));
		int noteCount = notes.findByPaper(p.id()).size();
		run.report(p.displayName() + " · " + p.year(), Map.of("paperId", p.id(), "title", p.title(), "year",
				p.year() == null ? "" : p.year(), "authors", authorsShort(p.authors())));
		return """
				paperId：%s
				标题：%s
				简称：%s
				作者：%s
				年份：%s%s
				一句话概括：%s
				关键概念：%s
				规模：%d 页，%d 个片段；相关笔记 %d 篇
				摘要：%s
				""".formatted(p.id(), p.title(), nullToDash(p.shortName()), authorsLong(p.authors()), p.year(),
				p.arxivId() == null ? "（PDF 上传）" : " · arXiv:" + p.arxivId(), nullToDash(p.tldr()), concepts,
				p.pageCount(), p.chunkCount(), noteCount, clip(p.abstractText(), 900));
	}

	@Tool(name = "compare_papers", description = "就某个维度对比 2-4 篇文献库中的论文：为每篇检索与该维度最相关的原文片段（带编号），供你写对比分析。",
			resultConverter = PlainTextResult.class)
	public String comparePapers(@ToolParam(description = "要对比的论文列表：paperId、简称或标题，2-4 篇") List<String> papersToCompare,
			@ToolParam(description = "对比维度（英文更佳），如 how external tools or knowledge are used") String aspect,
			ToolContext ctx) {
		AgentRun run = run(ctx);
		if (papersToCompare == null || papersToCompare.size() < 2) {
			throw new IllegalArgumentException("papersToCompare 至少需要 2 篇论文");
		}
		String dimension = aspect == null || aspect.isBlank() ? "main method and contribution" : aspect;
		List<Paper> resolved = new ArrayList<>();
		List<String> missing = new ArrayList<>();
		for (String ref : papersToCompare.subList(0, Math.min(4, papersToCompare.size()))) {
			papers.resolve(ref).filter(p -> resolved.stream().noneMatch(r -> r.id().equals(p.id())))
				.ifPresentOrElse(resolved::add, () -> missing.add(ref));
		}
		if (resolved.size() < 2) {
			return "可对比的论文不足 2 篇（未找到：" + String.join("、", missing) + "）。现有论文：\n" + catalog();
		}
		StringBuilder sb = new StringBuilder("对比维度：" + dimension + "\n");
		List<Map<String, Object>> preview = new ArrayList<>();
		for (Paper p : resolved) {
			sb.append("\n## 《").append(p.title()).append("》（").append(p.displayName()).append("，").append(p.year())
				.append("）\n一句话概括：").append(nullToDash(p.tldr())).append('\n');
			List<Integer> ns = new ArrayList<>();
			for (Passage passage : retriever.search(dimension, 2, List.of(p.id()))) {
				Citation c = run.cite(passage, p.shortName());
				ns.add(c.n());
				sb.append('[').append(c.n()).append("] 第 ").append(passage.page()).append(" 页：")
					.append(clip(passage.text(), 420)).append('\n');
			}
			preview.add(Map.of("paperId", p.id(), "title", p.displayName(), "citations", ns));
		}
		if (!missing.isEmpty()) {
			sb.append("\n（未找到：").append(String.join("、", missing)).append("）");
		}
		sb.append("\n请据此按维度逐项对比（可用 Markdown 表格），并用编号引用。");
		run.report(resolved.size() + " 篇论文 · " + clip(dimension, 40), preview);
		return sb.toString();
	}

	@Tool(name = "save_note", description = "把内容保存为研究笔记（Markdown），可关联论文。用户要求记录、保存、整理成笔记时调用。",
			resultConverter = PlainTextResult.class)
	public String saveNote(@ToolParam(description = "笔记标题（中文，20 字以内）") String title,
			@ToolParam(description = "笔记正文，Markdown 格式，可包含要点列表与公式") String content,
			@ToolParam(description = "可选：关联论文的 paperId 或简称列表", required = false) List<String> papersToLink,
			ToolContext ctx) {
		AgentRun run = run(ctx);
		if (title == null || title.isBlank()) {
			throw new IllegalArgumentException("title 不能为空");
		}
		if (content == null || content.isBlank()) {
			throw new IllegalArgumentException("content 不能为空，请把要保存的正文写进 content");
		}
		List<String> ids = new ArrayList<>();
		List<String> names = new ArrayList<>();
		if (papersToLink != null) {
			for (String ref : papersToLink) {
				papers.resolve(ref).ifPresent(p -> {
					if (!ids.contains(p.id())) {
						ids.add(p.id());
						names.add(p.displayName());
					}
				});
			}
		}
		String body = content.length() > 8000 ? content.substring(0, 8000) : content;
		Note note = notes.create(clip(title.trim(), 60), body, "agent", run.conversationId(), ids, null);
		activity.log("note", note.title(), "研究助理保存的笔记", note.id());
		run.emit("note", Map.of("id", note.id(), "title", note.title()));
		run.report("已保存 · " + note.title(), Map.of("noteId", note.id(), "title", note.title(), "papers", names));
		return "笔记已保存：《" + note.title() + "》（id：" + note.id() + "）" + (names.isEmpty() ? "" : "，关联论文：" + String.join("、", names))
				+ "。请告诉用户可以在「研究笔记」中查看。";
	}

	@Tool(name = "generate_bibtex", description = "为论文生成 BibTeX 引用条目。可传文献库中的 paperId/简称/标题，或任意 arXiv ID。",
			resultConverter = PlainTextResult.class)
	public String generateBibtex(@ToolParam(description = "论文列表：paperId、简称、标题或 arXiv ID") List<String> papersToCite,
			ToolContext ctx) {
		AgentRun run = run(ctx);
		if (papersToCite == null || papersToCite.isEmpty()) {
			throw new IllegalArgumentException("papersToCite 不能为空");
		}
		List<String> entries = new ArrayList<>();
		List<String> missing = new ArrayList<>();
		for (String ref : papersToCite.subList(0, Math.min(10, papersToCite.size()))) {
			Optional<Paper> p = papers.resolve(ref);
			if (p.isPresent()) {
				entries.add(Bibtex.entry(p.get()));
				continue;
			}
			String id = ArxivIds.extract(ref);
			Optional<ArxivEntry> remote = id == null ? Optional.empty() : arxiv.fetch(id);
			remote.ifPresentOrElse(e -> entries.add(Bibtex.entry(e)), () -> missing.add(ref));
		}
		String bib = String.join("\n\n", new LinkedHashSet<>(entries));
		run.report(entries.size() + " 条 BibTeX", Map.of("bibtex", bib));
		return (entries.isEmpty() ? "没有生成任何条目。" : "```bibtex\n" + bib + "\n```")
				+ (missing.isEmpty() ? "" : "\n未找到：" + String.join("、", missing))
				+ "\n请把上面的 BibTeX 代码块原样展示给用户。";
	}

	// ------------------------------------------------------------------ helpers

	private static AgentRun run(ToolContext ctx) {
		Object run = ctx == null ? null : ctx.getContext().get(AgentRun.CONTEXT_KEY);
		if (!(run instanceof AgentRun r)) {
			throw new IllegalStateException("missing agent run context");
		}
		return r;
	}

	/** One line per paper — shown to the model when it names a paper that does not exist. */
	public String catalog() {
		return papers.findAll()
			.stream()
			.map(p -> "- " + p.id() + " · " + p.displayName() + " · " + p.title() + "（" + p.year() + "）")
			.collect(Collectors.joining("\n"));
	}

	private Map<String, String> shortNames() {
		Map<String, String> m = new LinkedHashMap<>();
		papers.findAll().forEach(p -> m.put(p.id(), p.shortName()));
		return m;
	}

	private static String label(String title, String shortName) {
		return shortName == null || shortName.isBlank() ? title : shortName;
	}

	static String clip(String s, int max) {
		if (s == null) {
			return "";
		}
		String t = s.replaceAll("\\s+", " ").trim();
		return t.length() <= max ? t : t.substring(0, max) + "…";
	}

	private static String nullToDash(String s) {
		return s == null || s.isBlank() ? "—" : s;
	}

	static String authorsShort(List<String> authors) {
		if (authors == null || authors.isEmpty()) {
			return "Unknown";
		}
		String last = authors.get(0).trim().replaceAll(".*\\s", "");
		return authors.size() > 1 ? last + " et al." : last;
	}

	private static String authorsLong(List<String> authors) {
		if (authors == null || authors.isEmpty()) {
			return "—";
		}
		return authors.size() <= 4 ? String.join(", ", authors)
				: String.join(", ", authors.subList(0, 4)) + " 等 " + authors.size() + " 人";
	}


}
