package dev.lumen.notes;

import java.util.List;
import java.util.Map;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.lumen.common.ApiException;
import dev.lumen.dashboard.ActivityRepository;

/**
 * Research notebook CRUD.
 */
@RestController
@RequestMapping("/api/notes")
public class NoteController {

	private final NoteRepository notes;

	private final ActivityRepository activity;

	public NoteController(NoteRepository notes, ActivityRepository activity) {
		this.notes = notes;
		this.activity = activity;
	}

	public record NoteInput(String title, String content, Boolean pinned, List<String> paperIds) {
	}

	@GetMapping
	List<Note> list(@RequestParam(required = false) String paperId) {
		return paperId == null ? notes.findAll() : notes.findByPaper(paperId);
	}

	@GetMapping("/{id}")
	Note get(@PathVariable String id) {
		return notes.findById(id).orElseThrow(() -> ApiException.notFound("笔记不存在"));
	}

	@PostMapping
	Note create(@RequestBody NoteInput in) {
		String title = in.title() == null || in.title().isBlank() ? "未命名笔记" : in.title().trim();
		Note note = notes.create(title, in.content() == null ? "" : in.content(), "user", null,
				in.paperIds() == null ? List.of() : in.paperIds(), null);
		activity.log("note", note.title(), "新建笔记", note.id());
		return note;
	}

	@PutMapping("/{id}")
	Note update(@PathVariable String id, @RequestBody NoteInput in) {
		return notes.update(id, in.title(), in.content(), in.pinned(), in.paperIds())
			.orElseThrow(() -> ApiException.notFound("笔记不存在"));
	}

	@DeleteMapping("/{id}")
	Map<String, Object> delete(@PathVariable String id) {
		if (!notes.delete(id)) {
			throw ApiException.notFound("笔记不存在");
		}
		return Map.of("ok", true);
	}

}
