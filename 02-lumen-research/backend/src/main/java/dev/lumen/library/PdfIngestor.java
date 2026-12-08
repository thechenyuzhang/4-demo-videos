package dev.lumen.library;

import java.io.IOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.reader.ExtractedTextFormatter;
import org.springframework.ai.reader.pdf.PagePdfDocumentReader;
import org.springframework.ai.reader.pdf.config.PdfDocumentReaderConfig;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;
import org.springframework.core.io.FileSystemResource;
import org.springframework.stereotype.Component;

import dev.lumen.config.LumenProperties;

/**
 * PDF → pages (PDFBox / Spring AI {@link PagePdfDocumentReader}) → token-based chunks
 * that keep the page they came from, so citations can jump to the right page.
 */
@Component
public class PdfIngestor {

	private static final Logger log = LoggerFactory.getLogger(PdfIngestor.class);

	private static final Pattern WATERMARK = Pattern
		.compile("arXiv:\\s?\\d{4}\\.\\d{4,5}v\\d+\\s*\\[[^\\]]{2,20}\\]\\s*\\d{1,2}\\s+\\w{3}\\s+\\d{4}");

	private static final Pattern HYPHEN_BREAK = Pattern.compile("(\\p{L})-\\s*\\n\\s*(\\p{Ll})");

	private static final Pattern YEAR_REF = Pattern.compile("\\b(19|20)\\d{2}[a-z]?[.,)]");

	private static final Pattern VENUE = Pattern
		.compile("(Proceedings|arXiv preprint|Conference|Journal|In Advances|NeurIPS|ICLR|ICML|ACL|EMNLP|CoRR|URL https?)");

	private final LumenProperties props;

	public PdfIngestor(LumenProperties props) {
		this.props = props;
	}

	public record Parsed(List<Document> pages, int pageCount) {

		public String firstPagesText(int maxChars) {
			StringBuilder sb = new StringBuilder();
			for (Document d : pages) {
				if (sb.length() >= maxChars) {
					break;
				}
				sb.append(d.getText()).append('\n');
			}
			return sb.length() > maxChars ? sb.substring(0, maxChars) : sb.toString();
		}

	}

	/**
	 * Extracts text page by page with PDFBox's reading-order stripper (keeps two-column
	 * papers readable and close to what pdf.js shows, which the citation highlighter
	 * relies on). Falls back to Spring AI's layout-preserving {@link PagePdfDocumentReader}.
	 */
	public Parsed parse(Path pdf) {
		List<Document> raw;
		try {
			raw = readingOrderPages(pdf);
		}
		catch (IOException | RuntimeException ex) {
			log.warn("PDFBox reading-order extraction failed for {} ({}); using PagePdfDocumentReader", pdf.getFileName(),
					ex.getMessage());
			PdfDocumentReaderConfig config = PdfDocumentReaderConfig.builder()
				.withPagesPerDocument(1)
				.withPageExtractedTextFormatter(ExtractedTextFormatter.builder().build())
				.build();
			raw = new PagePdfDocumentReader(new FileSystemResource(pdf), config).get();
		}
		List<Document> pages = new ArrayList<>();
		int maxPage = 0;
		for (Document d : raw) {
			int page = d.getMetadata().get(PagePdfDocumentReader.METADATA_START_PAGE_NUMBER) instanceof Number n
					? n.intValue() : pages.size() + 1;
			maxPage = Math.max(maxPage, page);
			String text = clean(d.getText());
			if (text.length() < 40) {
				continue;
			}
			pages.add(Document.builder().text(text).metadata("page", page).build());
		}
		return new Parsed(pages, Math.max(maxPage, raw.size()));
	}

	private static List<Document> readingOrderPages(Path pdf) throws IOException {
		List<Document> out = new ArrayList<>();
		try (PDDocument doc = Loader.loadPDF(pdf.toFile())) {
			PDFTextStripper stripper = new PDFTextStripper();
			stripper.setSortByPosition(false);
			stripper.setSuppressDuplicateOverlappingText(true);
			int n = doc.getNumberOfPages();
			for (int i = 1; i <= n; i++) {
				stripper.setStartPage(i);
				stripper.setEndPage(i);
				out.add(Document.builder()
					.text(stripper.getText(doc))
					.metadata(PagePdfDocumentReader.METADATA_START_PAGE_NUMBER, i)
					.build());
			}
		}
		return out;
	}

	/** Splits page documents into chunks with ids {@code <paperId>:c<n>}; skips bibliography chunks. */
	public List<Document> chunk(Parsed parsed, String paperId, String title) {
		TokenTextSplitter splitter = TokenTextSplitter.builder()
			.withChunkSize(props.rag().chunkTokens())
			.withChunkOverlap(props.rag().chunkOverlap())
			.withMinChunkSizeChars(200)
			.withMinChunkLengthToEmbed(60)
			.withKeepSeparator(true)
			.build();
		List<Document> out = new ArrayList<>();
		int index = 0;
		for (Document page : parsed.pages()) {
			for (Document piece : splitter.apply(List.of(page))) {
				String text = piece.getText() == null ? "" : piece.getText().trim();
				if (text.length() < 80 || looksLikeReferences(text)) {
					continue;
				}
				Map<String, Object> md = new HashMap<>();
				md.put("paperId", paperId);
				md.put("title", title);
				md.put("page", page.getMetadata().get("page"));
				md.put("chunkIndex", index);
				out.add(Document.builder().id(paperId + ":c" + index).text(text).metadata(md).build());
				index++;
			}
		}
		return out;
	}

	static String clean(String text) {
		if (text == null) {
			return "";
		}
		String s = WATERMARK.matcher(text).replaceAll(" ");
		Matcher m = HYPHEN_BREAK.matcher(s);
		s = m.replaceAll("$1$2");
		s = s.replace(' ', ' ')
			.replace("ﬁ", "fi")
			.replace("ﬂ", "fl")
			.replace("ﬀ", "ff")
			.replace("ﬃ", "ffi")
			.replace("ﬄ", "ffl");
		s = s.replaceAll("[ \\t\\x0B\\f\\r]+", " ");
		s = s.replaceAll("\\s*\\n\\s*", "\n");
		// Join soft line breaks inside sentences; keep breaks after sentence ends.
		s = s.replaceAll("(?<![.!?:])\\n(?=\\p{Ll}|\\d)", " ");
		return s.trim();
	}

	static boolean looksLikeReferences(String text) {
		int years = count(YEAR_REF, text);
		int venues = count(VENUE, text);
		double per1k = years * 1000.0 / Math.max(300, text.length());
		return (per1k >= 5 && venues >= 2) || (text.startsWith("References") && years >= 3);
	}

	private static int count(Pattern p, String text) {
		Matcher m = p.matcher(text);
		int n = 0;
		while (m.find()) {
			n++;
		}
		return n;
	}

}
