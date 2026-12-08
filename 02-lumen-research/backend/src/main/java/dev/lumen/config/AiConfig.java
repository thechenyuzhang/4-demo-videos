package dev.lumen.config;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import dev.lumen.rag.ChunkStore;

/**
 * Spring AI wiring: a shared {@link ChatClient}, the persisted vector store, and the
 * worker pool that runs streaming jobs (agent runs, imports, summaries).
 */
@Configuration(proxyBeanMethods = false)
public class AiConfig {

	@Bean
	ChatClient chatClient(ChatClient.Builder builder) {
		return builder.build();
	}

	@Bean
	ChunkStore chunkStore(EmbeddingModel embeddingModel, LumenProperties props) {
		ChunkStore store = new ChunkStore(embeddingModel);
		store.restore(props.vectorFile());
		return store;
	}

	@Bean(destroyMethod = "shutdownNow")
	ExecutorService lumenWorkers() {
		AtomicInteger n = new AtomicInteger();
		return Executors.newCachedThreadPool(r -> {
			Thread t = new Thread(r, "lumen-worker-" + n.incrementAndGet());
			t.setDaemon(true);
			return t;
		});
	}

}
