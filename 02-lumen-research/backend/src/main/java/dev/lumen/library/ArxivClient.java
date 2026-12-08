package dev.lumen.library;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import javax.xml.parsers.DocumentBuilderFactory;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;

import dev.lumen.common.ApiException;
import dev.lumen.common.Json;
import dev.lumen.config.LumenProperties;

/**
 * Client for the public arXiv API. Every request (API or PDF) goes through one throttle
 * so the app never sends more than one request per {@code lumen.arxiv.min-interval}
 * (3 s, per arXiv's terms of use). Metadata is cached on disk so re-seeding is offline.
 */
@Component
public class ArxivClient {

	private static final Logger log = LoggerFactory.getLogger(ArxivClient.class);

	private static final String ATOM = "http://www.w3.org/2005/Atom";

	private static final String ARXIV_NS = "http://arxiv.org/schemas/atom";

	private static final String USER_AGENT = "LumenResearchAgent/1.0 (local demo)";

	private final HttpClient http = HttpClient.newBuilder()
		.followRedirects(HttpClient.Redirect.NORMAL)
		.connectTimeout(Duration.ofSeconds(15))
		.build();

	private final LumenProperties props;

	private final Json json;

	private final Object throttleLock = new Object();

	private long lastRequestAt;

	public ArxivClient(LumenProperties props, Json json) {
		this.props = props;
		this.json = json;
	}

	public List<ArxivEntry> search(String query, int max) {
		String q = query == null ? "" : query.trim();
		if (q.isEmpty()) {
			throw ApiException.badRequest("请输入检索关键词");
		}
		String searchQuery = buildQuery(q);
		String url = props.arxiv().apiUrl() + "?search_query=" + URLEncoder.encode(searchQuery, StandardCharsets.UTF_8)
				+ "&start=0&max_results=" + Math.max(1, Math.min(max, 20)) + "&sortBy=relevance&sortOrder=descending";
		return parse(get(url));
	}

	public Optional<ArxivEntry> fetch(String arxivId) {
		Path cache = metaCache(arxivId);
		if (Files.exists(cache)) {
			try {
				return Optional.of(json.read(Files.readString(cache), ArxivEntry.class));
			}
			catch (IOException | RuntimeException ex) {
				log.warn("Ignoring corrupt arXiv cache {}", cache);
			}
		}
		String url = props.arxiv().apiUrl() + "?id_list=" + URLEncoder.encode(arxivId, StandardCharsets.UTF_8)
				+ "&max_results=1";
		List<ArxivEntry> entries = parse(get(url));
		Optional<ArxivEntry> entry = entries.stream().filter(e -> e.title() != null && !e.title().isBlank()).findFirst();
		entry.ifPresent(e -> {
			try {
				Files.createDirectories(cache.getParent());
				Files.writeString(cache, json.write(e));
			}
			catch (IOException ex) {
				log.warn("Could not cache arXiv metadata for {}", arxivId);
			}
		});
		return entry;
	}

	/** Downloads the PDF unless it is already cached; returns the local file. */
	public Path downloadPdf(String arxivId, Path dir) {
		Path target = dir.resolve(ArxivIds.paperId(arxivId) + ".pdf");
		if (Files.exists(target) && sizeOf(target) > 10_000) {
			return target;
		}
		throttle();
		HttpRequest request = HttpRequest.newBuilder(URI.create(props.arxiv().pdfUrl() + arxivId))
			.timeout(Duration.ofSeconds(90))
			.header("User-Agent", USER_AGENT)
			.GET()
			.build();
		try {
			Files.createDirectories(dir);
			Path tmp = Files.createTempFile(dir, "dl-", ".part");
			HttpResponse<InputStream> res = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
			if (res.statusCode() != 200) {
				Files.deleteIfExists(tmp);
				throw new ApiException(HttpStatus.BAD_GATEWAY, "arXiv PDF 下载失败（HTTP " + res.statusCode() + "）");
			}
			try (InputStream in = res.body()) {
				Files.copy(in, tmp, StandardCopyOption.REPLACE_EXISTING);
			}
			Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING);
			return target;
		}
		catch (IOException ex) {
			throw new ApiException(HttpStatus.BAD_GATEWAY, "无法连接 arXiv：" + ex.getMessage());
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "下载被中断");
		}
	}

	private static long sizeOf(Path p) {
		try {
			return Files.size(p);
		}
		catch (IOException ex) {
			return 0;
		}
	}

	private Path metaCache(String arxivId) {
		return props.dataDir().resolve("raw/meta/" + ArxivIds.paperId(arxivId) + ".json");
	}

	/** Free text → arXiv query: quoted phrases kept, words AND-ed over all fields. */
	static String buildQuery(String q) {
		if (q.matches(".*\\b(ti|au|abs|all|cat):.*")) {
			return q;
		}
		Set<String> terms = new LinkedHashSet<>();
		var m = java.util.regex.Pattern.compile("\"([^\"]+)\"|(\\S+)").matcher(q);
		while (m.find()) {
			String term = m.group(1) != null ? "\"" + m.group(1) + "\"" : m.group(2).replaceAll("[\"()]", "");
			if (!term.isBlank() && !Set.of("and", "or", "the", "of", "a", "an", "in", "on", "for").contains(term.toLowerCase())) {
				terms.add(term);
			}
		}
		return terms.stream().limit(8).map(t -> "all:" + t).collect(Collectors.joining(" AND "));
	}

	private String get(String url) {
		throttle();
		HttpRequest request = HttpRequest.newBuilder(URI.create(url))
			.timeout(Duration.ofSeconds(30))
			.header("User-Agent", USER_AGENT)
			.GET()
			.build();
		try {
			HttpResponse<String> res = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
			if (res.statusCode() != 200) {
				throw new ApiException(HttpStatus.BAD_GATEWAY, "arXiv 接口返回 HTTP " + res.statusCode() + "，请稍后再试");
			}
			return res.body();
		}
		catch (IOException ex) {
			throw new ApiException(HttpStatus.BAD_GATEWAY, "无法连接 arXiv：" + ex.getMessage());
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "请求被中断");
		}
	}

	private void throttle() {
		synchronized (throttleLock) {
			long wait = lastRequestAt + props.arxiv().minInterval().toMillis() - System.currentTimeMillis();
			if (wait > 0) {
				try {
					Thread.sleep(wait);
				}
				catch (InterruptedException ex) {
					Thread.currentThread().interrupt();
				}
			}
			lastRequestAt = System.currentTimeMillis();
		}
	}

	static List<ArxivEntry> parse(String xml) {
		try {
			DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
			f.setNamespaceAware(true);
			f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
			f.setExpandEntityReferences(false);
			Document doc = f.newDocumentBuilder().parse(new java.io.ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8)));
			NodeList entries = doc.getElementsByTagNameNS(ATOM, "entry");
			List<ArxivEntry> out = new ArrayList<>();
			for (int i = 0; i < entries.getLength(); i++) {
				Element e = (Element) entries.item(i);
				String idUrl = text(e, ATOM, "id");
				String arxivId = ArxivIds.extract(idUrl);
				if (arxivId == null) {
					continue;
				}
				String title = clean(text(e, ATOM, "title"));
				String summary = clean(text(e, ATOM, "summary"));
				String published = text(e, ATOM, "published");
				Integer year = published != null && published.length() >= 4 ? Integer.valueOf(published.substring(0, 4)) : null;
				List<String> authors = new ArrayList<>();
				NodeList authorNodes = e.getElementsByTagNameNS(ATOM, "author");
				for (int a = 0; a < authorNodes.getLength(); a++) {
					authors.add(clean(text((Element) authorNodes.item(a), ATOM, "name")));
				}
				Set<String> categories = new LinkedHashSet<>();
				String primary = null;
				NodeList prim = e.getElementsByTagNameNS(ARXIV_NS, "primary_category");
				if (prim.getLength() > 0) {
					primary = ((Element) prim.item(0)).getAttribute("term");
					categories.add(primary);
				}
				NodeList cats = e.getElementsByTagNameNS(ATOM, "category");
				for (int c = 0; c < cats.getLength(); c++) {
					categories.add(((Element) cats.item(c)).getAttribute("term"));
				}
				out.add(new ArxivEntry(arxivId, title, authors, year, published == null ? null : published.substring(0, 10),
						summary, new ArrayList<>(categories), primary, "https://arxiv.org/abs/" + arxivId,
						"https://arxiv.org/pdf/" + arxivId));
			}
			return out;
		}
		catch (Exception ex) {
			throw new ApiException(HttpStatus.BAD_GATEWAY, "无法解析 arXiv 返回结果");
		}
	}

	private static String text(Element parent, String ns, String tag) {
		NodeList nodes = parent.getElementsByTagNameNS(ns, tag);
		for (int i = 0; i < nodes.getLength(); i++) {
			Node n = nodes.item(i);
			if (n.getParentNode() == parent) {
				return n.getTextContent();
			}
		}
		return nodes.getLength() > 0 ? nodes.item(0).getTextContent() : null;
	}

	private static String clean(String s) {
		return s == null ? "" : Arrays.stream(s.split("\\s+")).filter(t -> !t.isEmpty()).collect(Collectors.joining(" "));
	}

}
