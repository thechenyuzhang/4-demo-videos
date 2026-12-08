package dev.lumen.review;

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

import dev.lumen.common.ApiException;

/**
 * Literature review generation and history.
 */
@RestController
@RequestMapping("/api/reviews")
public class ReviewController {

	private final ReviewService service;

	private final ReviewRepository reviews;

	public ReviewController(ReviewService service, ReviewRepository reviews) {
		this.service = service;
		this.reviews = reviews;
	}

	public record ReviewRequest(String topic, List<String> paperIds) {
	}

	@PostMapping(produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	SseEmitter generate(@RequestBody ReviewRequest req) {
		return service.generate(req.topic(), req.paperIds());
	}

	@GetMapping
	List<ReviewRepository.Review> list() {
		return reviews.findAll();
	}

	@GetMapping("/{id}")
	ReviewRepository.Review get(@PathVariable String id) {
		return reviews.findById(id).orElseThrow(() -> ApiException.notFound("综述不存在"));
	}

	@DeleteMapping("/{id}")
	Map<String, Object> delete(@PathVariable String id) {
		if (!reviews.delete(id)) {
			throw ApiException.notFound("综述不存在");
		}
		return Map.of("ok", true);
	}

}
