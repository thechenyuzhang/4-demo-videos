package dev.lumen.graph;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Knowledge graph endpoint.
 */
@RestController
public class GraphController {

	private final GraphService graph;

	public GraphController(GraphService graph) {
		this.graph = graph;
	}

	@GetMapping("/api/graph")
	GraphService.Graph graph() {
		return graph.build();
	}

}
