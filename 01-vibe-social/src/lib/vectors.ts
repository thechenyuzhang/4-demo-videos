/** Small, dependency-free vector helpers. Vectors are L2-normalised Float32Arrays. */

export type Vec = Float32Array;

export function toBuffer(v: ArrayLike<number>): Buffer {
  const f = v instanceof Float32Array ? v : Float32Array.from(v);
  return Buffer.from(f.buffer, f.byteOffset, f.byteLength);
}

export function fromBuffer(b: Buffer | Uint8Array | null | undefined): Vec | null {
  if (!b || b.byteLength === 0) return null;
  // Copy so the Float32Array is 4-byte aligned regardless of the source buffer offset.
  const copy = new Uint8Array(b.byteLength);
  copy.set(b);
  return new Float32Array(copy.buffer);
}

export function normalize(v: ArrayLike<number>): Vec {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  const n = Math.sqrt(s) || 1;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n;
  return out;
}

/** Cosine similarity of two normalised vectors (= dot product). */
export function cosine(a: Vec | null, b: Vec | null): number {
  if (!a || !b || a.length !== b.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** Weighted mean of vectors, normalised. */
export function blend(parts: { v: Vec; w: number }[]): Vec | null {
  const valid = parts.filter((p) => p.v && p.w > 0);
  if (!valid.length) return null;
  const out = new Float32Array(valid[0].v.length);
  for (const { v, w } of valid) for (let i = 0; i < out.length; i++) out[i] += v[i] * w;
  return normalize(out);
}

/** int8 quantisation used for the committed seed-embedding cache (keeps the repo small). */
export function quantize(v: ArrayLike<number>): string {
  let max = 0;
  for (let i = 0; i < v.length; i++) max = Math.max(max, Math.abs(v[i]));
  const scale = max / 127 || 1;
  const q = new Int8Array(v.length);
  for (let i = 0; i < v.length; i++) q[i] = Math.round(v[i] / scale);
  const header = new Float32Array([scale]);
  return Buffer.concat([Buffer.from(header.buffer), Buffer.from(q.buffer)]).toString("base64");
}

export function dequantize(s: string): Vec {
  const buf = Buffer.from(s, "base64");
  const scale = buf.readFloatLE(0);
  const out = new Float32Array(buf.byteLength - 4);
  for (let i = 0; i < out.length; i++) out[i] = buf.readInt8(4 + i) * scale;
  return normalize(out);
}
