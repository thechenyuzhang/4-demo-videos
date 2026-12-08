package dev.lumen;

import java.nio.file.Files;
import java.nio.file.Path;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/**
 * 求索 Lumen · AI research agent. Spring Boot + Spring AI + local Ollama.
 */
@SpringBootApplication
@ConfigurationPropertiesScan
public class LumenApplication {

	public static void main(String[] args) throws Exception {
		// H2 needs an explicit path: resolve the data directory once, before Spring starts.
		String configured = System.getenv().getOrDefault("LUMEN_DATA_DIR", "../data");
		Path dataDir = Path.of(configured).toAbsolutePath().normalize();
		Files.createDirectories(dataDir.resolve("db"));
		Files.createDirectories(dataDir.resolve("raw/pdfs"));
		System.setProperty("lumen.data-dir", dataDir.toString());
		SpringApplication.run(LumenApplication.class, args);
	}

}
