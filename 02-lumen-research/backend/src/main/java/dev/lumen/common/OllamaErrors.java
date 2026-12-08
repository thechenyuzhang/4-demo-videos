package dev.lumen.common;

import java.net.ConnectException;

/**
 * Turns low-level failures into short Chinese messages the UI can show in a toast.
 */
public final class OllamaErrors {

	private OllamaErrors() {
	}

	public static String describe(Throwable ex) {
		Throwable t = ex;
		while (t != null) {
			if (t instanceof ConnectException || (t.getMessage() != null && t.getMessage().contains("Connection refused"))) {
				return "无法连接本地 Ollama，请确认 Ollama 正在运行（ollama serve）";
			}
			if (t instanceof ApiException api) {
				return api.getMessage();
			}
			t = t.getCause();
		}
		String msg = ex.getMessage();
		return (msg == null || msg.isBlank()) ? "服务器内部错误" : "处理失败：" + truncate(msg, 160);
	}

	private static String truncate(String s, int max) {
		return s.length() <= max ? s : s.substring(0, max) + "…";
	}

}
