package dev.lumen.common;

import java.security.SecureRandom;

/**
 * Short, URL-safe random identifiers.
 */
public final class Ids {

	private static final char[] ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789".toCharArray();

	private static final SecureRandom RANDOM = new SecureRandom();

	private Ids() {
	}

	public static String next(String prefix) {
		char[] buf = new char[10];
		for (int i = 0; i < buf.length; i++) {
			buf[i] = ALPHABET[RANDOM.nextInt(ALPHABET.length)];
		}
		return prefix + "_" + new String(buf);
	}

}
