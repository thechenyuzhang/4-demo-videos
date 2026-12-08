package dev.lumen.admin;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import dev.lumen.common.ApiException;
import dev.lumen.config.LumenProperties;
import dev.lumen.rag.ChunkStore;

/**
 * Deterministic demo state: after seeding, the H2 database (SQL script) and the vector
 * file are snapshotted; reset restores both in a couple of seconds.
 */
@Service
public class SnapshotService {

	private static final Logger log = LoggerFactory.getLogger(SnapshotService.class);

	private final JdbcTemplate jdbc;

	private final ChunkStore chunks;

	private final LumenProperties props;

	public SnapshotService(JdbcTemplate jdbc, ChunkStore chunks, LumenProperties props) {
		this.jdbc = jdbc;
		this.chunks = chunks;
		this.props = props;
	}

	public boolean exists() {
		return Files.exists(dbScript()) && Files.exists(vectorSnapshot());
	}

	public synchronized void snapshot() {
		try {
			Files.createDirectories(props.snapshotDir());
			jdbc.execute("SCRIPT TO '" + dbScript().toString().replace("'", "''") + "'");
			chunks.persist(props.vectorFile());
			Files.copy(props.vectorFile(), vectorSnapshot(), StandardCopyOption.REPLACE_EXISTING);
			log.info("Snapshot written to {}", props.snapshotDir());
		}
		catch (IOException ex) {
			throw new IllegalStateException("Snapshot failed", ex);
		}
	}

	public synchronized void restore() {
		if (!exists()) {
			throw ApiException.notFound("尚无快照，请先运行 setup.sh 完成初始化");
		}
		jdbc.execute("DROP ALL OBJECTS");
		jdbc.execute("RUNSCRIPT FROM '" + dbScript().toString().replace("'", "''") + "'");
		chunks.restore(vectorSnapshot());
		chunks.persist(props.vectorFile());
		log.info("Demo state restored from snapshot");
	}

	private Path dbScript() {
		return props.snapshotDir().resolve("lumen.sql");
	}

	private Path vectorSnapshot() {
		return props.snapshotDir().resolve("vectors.json");
	}

}
