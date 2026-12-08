package dev.lumen.library;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import dev.lumen.common.ApiException;
import dev.lumen.common.Json;
import dev.lumen.common.SseStream;
import dev.lumen.config.LumenProperties;
import dev.lumen.rag.ChunkStore;

/**
 * Library: papers, PDFs, arXiv search and the import pipeline.
 */
@RestController
@RequestMapping("/api")
public class LibraryController {

	private final PaperRepository papers;

	private final ImportService imports;

	private final ArxivClient arxiv;

	private final ChunkStore chunks;

	private final LumenProperties props;

	private final Json json;

	public LibraryController(PaperRepository papers, ImportService imports, ArxivClient arxiv, ChunkStore chunks,
			LumenProperties props, Json json) {
		this.papers = papers;
		this.imports = imports;
		this.arxiv = arxiv;
		this.chunks = chunks;
		this.props = props;
		this.json = json;
	}

	@GetMapping("/papers")
	List<Paper> list() {
		return papers.findAll();
	}

	@GetMapping("/papers/{id}")
	Paper get(@PathVariable String id) {
		return papers.findById(id).orElseThrow(() -> ApiException.notFound("论文不存在"));
	}

	@DeleteMapping("/papers/{id}")
	Map<String, Object> delete(@PathVariable String id) {
		imports.deletePaper(id);
		return Map.of("ok", true);
	}

	@GetMapping("/papers/{id}/pdf")
	ResponseEntity<Resource> pdf(@PathVariable String id) {
		Paper p = get(id);
		Path file = props.pdfDir().resolve(p.pdfFile() == null ? "missing" : p.pdfFile());
		if (!Files.exists(file)) {
			throw ApiException.notFound("PDF 文件不存在");
		}
		return ResponseEntity.ok()
			.contentType(MediaType.APPLICATION_PDF)
			.cacheControl(CacheControl.noCache())
			.body(new FileSystemResource(file));
	}

	public record ChunkView(String id, int page, int index, String text) {
	}

	@GetMapping("/papers/{id}/chunks")
	List<ChunkView> chunks(@PathVariable String id) {
		return chunks.chunksOf(id)
			.stream()
			.map(c -> new ChunkView(c.id(), c.page(), c.index(), c.text()))
			.toList();
	}

	public record ArxivHit(String arxivId, String title, List<String> authors, Integer year, String summary,
			List<String> categories, String absUrl, String paperId, boolean inLibrary) {
	}

	@GetMapping("/arxiv/search")
	List<ArxivHit> searchArxiv(@RequestParam String q, @RequestParam(defaultValue = "8") int max) {
		Set<String> inLibrary = papers.findAll().stream().map(Paper::arxivId).filter(a -> a != null)
			.collect(Collectors.toSet());
		return arxiv.search(q, max)
			.stream()
			.map(e -> new ArxivHit(e.arxivId(), e.title(), e.authors(), e.year(), e.summary(), e.categories(),
					e.absUrl(), ArxivIds.paperId(e.arxivId()), inLibrary.contains(e.arxivId())))
			.toList();
	}

	public record ImportRequest(String ref) {
	}

	@PostMapping("/imports")
	ImportJob.View importArxiv(@RequestBody ImportRequest req) {
		return imports.startArxiv(req.ref()).view();
	}

	@PostMapping(path = "/imports/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	ImportJob.View upload(@RequestPart("file") MultipartFile file) {
		return imports.startUpload(file).view();
	}

	@GetMapping("/imports")
	List<ImportJob.View> jobs() {
		return imports.recentJobs();
	}

	@GetMapping(path = "/imports/{id}/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	SseEmitter jobEvents(@PathVariable String id) {
		ImportJob job = imports.job(id).orElseThrow(() -> ApiException.notFound("导入任务不存在"));
		SseStream sse = new SseStream(json);
		job.addListener(sse);
		return sse.emitter();
	}

	@GetMapping(path = "/bibtex", produces = MediaType.TEXT_PLAIN_VALUE)
	String bibtex(@RequestParam String ids) {
		List<String> list = Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
		return Bibtex.all(papers.findByIds(list));
	}

}
