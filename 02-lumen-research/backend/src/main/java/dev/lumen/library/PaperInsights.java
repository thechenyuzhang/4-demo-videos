package dev.lumen.library;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;

import dev.lumen.ai.Llm;

/**
 * LLM-extracted paper metadata: short name, Chinese TL;DR, topic tags and key concepts
 * (the nodes of the knowledge graph). Uses schema-constrained JSON output.
 */
@Service
public class PaperInsights {

	private static final Logger log = LoggerFactory.getLogger(PaperInsights.class);

	private static final Map<String, String> CATEGORY_LABELS = Map.ofEntries(Map.entry("cs.CL", "自然语言处理"),
			Map.entry("cs.LG", "机器学习"), Map.entry("cs.CV", "计算机视觉"), Map.entry("cs.AI", "人工智能"),
			Map.entry("stat.ML", "统计学习"), Map.entry("cs.IR", "信息检索"), Map.entry("cs.NE", "神经计算"),
			Map.entry("cs.RO", "机器人"), Map.entry("cs.SE", "软件工程"), Map.entry("cs.HC", "人机交互"));

	private static final String SYSTEM = "你是严谨的科研文献分析助手。只输出符合要求的 JSON，不要输出其它内容。";

	private static final Map<String, Object> INSIGHT_SCHEMA = Map.of("type", "object", "properties",
			Map.of("short_name", Map.of("type", "string"), "tldr", Map.of("type", "string"), "tags",
					Map.of("type", "array", "items", Map.of("type", "string")), "concepts",
					Map.of("type", "array", "items",
							Map.of("type", "object", "properties",
									Map.of("name", Map.of("type", "string"), "zh", Map.of("type", "string")), "required",
									List.of("name", "zh")))),
			"required", List.of("short_name", "tldr", "tags", "concepts"));

	private static final Map<String, Object> META_SCHEMA = Map.of("type", "object", "properties",
			Map.of("title", Map.of("type", "string"), "authors",
					Map.of("type", "array", "items", Map.of("type", "string")), "year", Map.of("type", "integer"),
					"abstract", Map.of("type", "string")),
			"required", List.of("title", "authors", "year", "abstract"));

	private final Llm llm;

	public PaperInsights(Llm llm) {
		this.llm = llm;
	}

	public record Insight(String shortName, String tldr, List<String> tags, List<Concept> concepts) {
	}

	public record ExtractedMeta(String title, List<String> authors, Integer year, String abstractText) {
	}

	public Insight extract(String title, String abstractText, List<String> categories, List<String> knownConcepts) {
		String known = knownConcepts.isEmpty() ? ""
				: "\n文献库中已有的概念（若含义相同，请直接复用完全相同的英文名称，便于构建知识图谱）：" + String.join(", ",
						knownConcepts.subList(0, Math.min(48, knownConcepts.size())));
		String user = """
				论文标题：%s
				摘要：%s

				请输出 JSON：
				- short_name：该论文或方法在学界的常用简称（如 Transformer、BERT、RAG、LoRA、ViT），若没有则用 1-3 个英文单词概括
				- tldr：一句话中文概括核心贡献，不超过 50 个汉字
				- tags：2 个中文研究方向标签（如 大语言模型、参数高效微调、扩散模型）
				- concepts：6 个关键技术概念，name 为标准英文术语（1-4 个单词，Title Case），zh 为对应的中文术语%s
				""".formatted(title, truncate(abstractText, 1800), known);
		List<String> tags = new ArrayList<>();
		categories.stream().map(CATEGORY_LABELS::get).filter(l -> l != null).limit(1).forEach(tags::add);
		try {
			JsonNode node = llm.structured(SYSTEM, user, INSIGHT_SCHEMA, 420);
			String shortName = trimTo(node.path("short_name").asString(""), 40);
			String tldr = trimTo(node.path("tldr").asString(""), 120);
			Set<String> tagSet = new LinkedHashSet<>(tags);
			for (JsonNode t : node.path("tags")) {
				String tag = trimTo(t.asString(""), 16);
				if (!tag.isBlank()) {
					tagSet.add(tag);
				}
			}
			List<Concept> concepts = new ArrayList<>();
			Set<String> keys = new LinkedHashSet<>();
			double weight = 1.0;
			for (JsonNode c : node.path("concepts")) {
				String name = trimTo(c.path("name").asString(""), 60);
				String key = Concept.normalize(name);
				if (key.isBlank() || !keys.add(key) || concepts.size() >= 7) {
					continue;
				}
				concepts.add(new Concept(key, name, trimTo(c.path("zh").asString(""), 30), weight));
				weight = Math.max(0.4, weight - 0.1);
			}
			return new Insight(shortName.isBlank() ? null : shortName, tldr, new ArrayList<>(tagSet).subList(0,
					Math.min(4, tagSet.size())), concepts);
		}
		catch (RuntimeException ex) {
			log.warn("Insight extraction failed for '{}': {}", title, ex.getMessage());
			return new Insight(null, null, tags, List.of());
		}
	}

	public ExtractedMeta extractMetadata(String firstPages, String fallbackTitle) {
		String user = """
				以下是一篇学术论文 PDF 前几页的文本。请提取论文的元数据并输出 JSON：
				- title：论文标题（原文）
				- authors：作者姓名列表（原文，最多 12 位）
				- year：发表年份（整数，无法判断时填 0）
				- abstract：摘要原文（不超过 1500 字符）

				---
				%s
				""".formatted(truncate(firstPages, 4000));
		try {
			JsonNode node = llm.structured(SYSTEM, user, META_SCHEMA, 700);
			List<String> authors = new ArrayList<>();
			for (JsonNode a : node.path("authors")) {
				String name = trimTo(a.asString(""), 80);
				if (!name.isBlank() && authors.size() < 12) {
					authors.add(name);
				}
			}
			int year = node.path("year").asInt(0);
			String title = trimTo(node.path("title").asString(""), 300);
			return new ExtractedMeta(title.isBlank() ? fallbackTitle : title, authors,
					year > 1900 && year < 2100 ? year : null, trimTo(node.path("abstract").asString(""), 2000));
		}
		catch (RuntimeException ex) {
			log.warn("Metadata extraction failed: {}", ex.getMessage());
			return new ExtractedMeta(fallbackTitle, List.of(), null, truncate(firstPages, 900));
		}
	}

	static String truncate(String s, int max) {
		if (s == null) {
			return "";
		}
		return s.length() <= max ? s : s.substring(0, max) + "…";
	}

	private static String trimTo(String s, int max) {
		String t = s == null ? "" : s.trim();
		return t.length() <= max ? t : t.substring(0, max);
	}

}
