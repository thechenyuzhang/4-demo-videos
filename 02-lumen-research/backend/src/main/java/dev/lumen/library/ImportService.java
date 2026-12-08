package dev.lumen.library;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Consumer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import dev.lumen.common.ApiException;
import dev.lumen.common.Ids;
import dev.lumen.common.OllamaErrors;
import dev.lumen.config.LumenProperties;
import dev.lumen.dashboard.ActivityRepository;
import dev.lumen.rag.ChunkStore;

/**
 * Runs the ingestion pipeline 下载 → 解析 → 切块 → 向量化 → 入库 for arXiv papers and
 * uploaded PDFs. Imports are serialized (one at a time) so a demo machine is never
 * overloaded; progress is published on each {@link ImportJob}.
 */
@Service
public class ImportService {

	private static final Logger log = LoggerFactory.getLogger(ImportService.class);

	private static final int EMBED_BATCH = 16;

	private final ArxivClient arxiv;

	private final PdfIngestor ingestor;

	private final PaperInsights insights;

	private final PaperRepository papers;

	private final ChunkStore chunks;

	private final EmbeddingModel embeddingModel;

	private final ActivityRepository activity;

	private final LumenProperties props;

	private final ExecutorService workers;

	private final ReentrantLock ingestLock = new ReentrantLock(true);

	private final Map<String, ImportJob> jobs = Collections.synchronizedMap(new LinkedHashMap<>());

	public ImportService(ArxivClient arxiv, PdfIngestor ingestor, PaperInsights insights, PaperRepository papers,
			ChunkStore chunks, EmbeddingModel embeddingModel, ActivityRepository activity, LumenProperties props,
			ExecutorService lumenWorkers) {
		this.arxiv = arxiv;
		this.ingestor = ingestor;
		this.insights = insights;
		this.papers = papers;
		this.chunks = chunks;
		this.embeddingModel = embeddingModel;
		this.activity = activity;
		this.props = props;
		this.workers = lumenWorkers;
	}

	public Optional<ImportJob> job(String id) {
		return Optional.ofNullable(jobs.get(id));
	}

	public List<ImportJob.View> recentJobs() {
		synchronized (jobs) {
			List<ImportJob.View> views = new ArrayList<>(jobs.values().stream().map(ImportJob::view).toList());
			Collections.reverse(views);
			return views.subList(0, Math.min(views.size(), 12));
		}
	}

	/** Starts an asynchronous arXiv import (id or URL). */
	public ImportJob startArxiv(String ref) {
		String arxivId = ArxivIds.extract(ref);
		if (arxivId == null) {
			throw ApiException.badRequest("无法识别 arXiv ID：" + ref);
		}
		ImportJob job = register(new ImportJob(Ids.next("job"), "arxiv", arxivId));
		workers.submit(() -> runSafely(job, () -> runArxiv(job, arxivId)));
		return job;
	}

	/** Starts an asynchronous import of an uploaded PDF. */
	public ImportJob startUpload(MultipartFile file) {
		if (file == null || file.isEmpty()) {
			throw ApiException.badRequest("请选择 PDF 文件");
		}
		String name = file.getOriginalFilename() == null ? "upload.pdf" : file.getOriginalFilename();
		if (!name.toLowerCase().endsWith(".pdf")) {
			throw ApiException.badRequest("仅支持 PDF 文件");
		}
		String paperId = Ids.next("up").replace('_', '-');
		Path target = props.pdfDir().resolve(paperId + ".pdf");
		try (InputStream in = file.getInputStream()) {
			Files.createDirectories(target.getParent());
			Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
		}
		catch (IOException ex) {
			throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "保存上传文件失败");
		}
		ImportJob job = register(new ImportJob(Ids.next("job"), "upload", name));
		workers.submit(() -> runSafely(job, () -> runUpload(job, paperId, target, name)));
		return job;
	}

	/**
	 * Imports synchronously (used by the agent's import_paper tool and the seeder).
	 * Returns the paper, or the existing one when it is already in the library.
	 */
	public Paper importArxivNow(String arxivId, Consumer<ImportJob.View> listener) {
		ImportJob job = register(new ImportJob(Ids.next("job"), "arxiv", arxivId));
		if (listener != null) {
			job.onUpdate(listener);
		}
		runSafely(job, () -> runArxiv(job, arxivId));
		ImportJob.View v = job.view();
		if ("error".equals(v.status())) {
			throw new ApiException(HttpStatus.BAD_GATEWAY, v.error());
		}
		return papers.findById(v.paperId()).orElseThrow();
	}

	private ImportJob register(ImportJob job) {
		synchronized (jobs) {
			jobs.put(job.id(), job);
			while (jobs.size() > 40) {
				jobs.remove(jobs.keySet().iterator().next());
			}
		}
		return job;
	}

	private void runSafely(ImportJob job, Runnable body) {
		ingestLock.lock();
		try {
			body.run();
		}
		catch (Exception ex) {
			log.warn("Import {} failed: {}", job.id(), ex.toString());
			job.fail(OllamaErrors.describe(ex));
		}
		finally {
			ingestLock.unlock();
		}
	}

	private void runArxiv(ImportJob job, String arxivId) {
		Optional<Paper> existing = papers.findByArxivId(arxivId);
		if (existing.isPresent()) {
			for (String s : ImportJob.STAGES) {
				job.stage(s, "done", "download".equals(s) ? "已在文献库中" : null);
			}
			job.done(existing.get().id(), existing.get().title());
			return;
		}
		job.stage("download", "active", "查询 arXiv 元数据");
		ArxivEntry entry = arxiv.fetch(arxivId)
			.orElseThrow(() -> ApiException.notFound("arXiv 上找不到论文 " + arxivId));
		job.title(entry.title());
		job.stage("download", "active", "下载 PDF");
		Path pdf = arxiv.downloadPdf(arxivId, props.pdfDir());
		job.stage("download", "done", String.format("%.1f MB", sizeMb(pdf)));

		String paperId = ArxivIds.paperId(arxivId);
		Paper draft = new Paper(paperId, arxivId, entry.title(), null, entry.authors(), entry.year(), entry.published(),
				entry.summary(), entry.categories(), List.of(), null, "arxiv", pdf.getFileName().toString(), 0, 0,
				"ready", false, Instant.now(), List.of());
		ingest(job, draft, pdf, false);
	}

	private void runUpload(ImportJob job, String paperId, Path pdf, String fileName) {
		job.stage("download", "done", String.format("已上传 · %.1f MB", sizeMb(pdf)));
		String fallbackTitle = fileName.replaceAll("(?i)\\.pdf$", "").replace('_', ' ');
		Paper draft = new Paper(paperId, null, fallbackTitle, null, List.of(), null, null, null, List.of(), List.of(),
				null, "upload", pdf.getFileName().toString(), 0, 0, "ready", false, Instant.now(), List.of());
		ingest(job, draft, pdf, true);
	}

	private void ingest(ImportJob job, Paper draft, Path pdf, boolean extractMetadata) {
		String paperId = draft.id();
		boolean inserted = false;
		try {
			job.stage("parse", "active", "PDFBox 逐页提取文本");
			PdfIngestor.Parsed parsed = ingestor.parse(pdf);
			if (parsed.pages().isEmpty()) {
				throw ApiException.badRequest("PDF 中没有可提取的文本（可能是扫描件）");
			}
			Paper paper = draft;
			if (extractMetadata) {
				job.stage("parse", "active", "识别标题、作者与摘要");
				PaperInsights.ExtractedMeta meta = insights.extractMetadata(parsed.firstPagesText(4000), draft.title());
				paper = new Paper(paperId, null, meta.title(), null, meta.authors(), meta.year(), null,
						meta.abstractText(), List.of(), List.of(), null, "upload", draft.pdfFile(), 0, 0, "ready", false,
						draft.createdAt(), List.of());
				job.title(meta.title());
			}
			job.stage("parse", "done", parsed.pageCount() + " 页");

			job.stage("chunk", "active", "按 token 切分并保留页码");
			List<Document> docs = ingestor.chunk(parsed, paperId, paper.title());
			job.stage("chunk", "done", docs.size() + " 个片段 · " + props.rag().chunkTokens() + " tokens/块");

			chunks.deletePaper(paperId);
			for (int i = 0; i < docs.size(); i += EMBED_BATCH) {
				List<Document> batch = docs.subList(i, Math.min(docs.size(), i + EMBED_BATCH));
				job.progress(40 + (int) (40.0 * i / docs.size()), "embed", i + "/" + docs.size() + " · qwen3-embedding");
				chunks.add(batch);
			}
			job.stage("embed", "done", docs.size() + " 个向量 · 1024 维");

			job.stage("index", "active", "抽取关键概念与标签");
			List<String> known = papers.allConcepts().values().stream().flatMap(List::stream).map(Concept::name)
				.distinct().sorted().toList();
			PaperInsights.Insight insight = insights.extract(paper.title(),
					paper.abstractText() == null ? parsed.firstPagesText(1500) : paper.abstractText(), paper.categories(),
					known);
			Paper stored = new Paper(paperId, paper.arxivId(), paper.title(), insight.shortName(), paper.authors(),
					paper.year(), paper.published(), paper.abstractText(), paper.categories(), insight.tags(),
					insight.tldr(), paper.source(), paper.pdfFile(), parsed.pageCount(), docs.size(), "ready", false,
					paper.createdAt(), List.of());
			papers.insert(stored);
			inserted = true;
			papers.saveInsights(paperId, insight.tldr(), insight.shortName(), insight.tags(), insight.concepts());
			job.stage("index", "active", "写入向量索引");
			String profile = stored.title() + "\n" + (stored.abstractText() == null ? "" : stored.abstractText());
			papers.saveEmbedding(paperId, embeddingModel.embed(profile));
			chunks.persist(props.vectorFile());
			activity.log("import", stored.title(),
					stored.chunkCount() + " 个片段 · " + (stored.source().equals("upload") ? "PDF 上传" : "arXiv " + stored.arxivId()),
					paperId);
			job.stage("index", "done", insight.concepts().size() + " 个概念");
			job.done(paperId, stored.title());
			log.info("Imported {} ({} pages, {} chunks)", paperId, parsed.pageCount(), docs.size());
		}
		catch (RuntimeException ex) {
			chunks.deletePaper(paperId);
			if (inserted) {
				papers.delete(paperId);
			}
			throw ex;
		}
	}

	public void deletePaper(String paperId) {
		Paper paper = papers.findById(paperId).orElseThrow(() -> ApiException.notFound("论文不存在"));
		ingestLock.lock();
		try {
			chunks.deletePaper(paperId);
			chunks.persist(props.vectorFile());
			papers.delete(paperId);
			if ("upload".equals(paper.source()) && paper.pdfFile() != null) {
				Files.deleteIfExists(props.pdfDir().resolve(paper.pdfFile()));
			}
			activity.log("delete", paper.title(), "已从文献库移除", paperId);
		}
		catch (IOException ex) {
			log.warn("Could not delete PDF of {}", paperId);
		}
		finally {
			ingestLock.unlock();
		}
	}

	private static double sizeMb(Path p) {
		try {
			return Files.size(p) / 1024.0 / 1024.0;
		}
		catch (IOException ex) {
			return 0;
		}
	}

}
