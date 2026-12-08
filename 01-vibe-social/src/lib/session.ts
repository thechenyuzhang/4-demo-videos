import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Demo auth: an HMAC-signed cookie holding the user id. There are no passwords — the login
 * screen lets you pick a seeded persona or create a new one.
 */
const COOKIE = "vibe_session";
const SECRET = process.env.SESSION_SECRET ?? "vibe-local-demo-secret";

function sign(userId: string) {
  return crypto.createHmac("sha256", SECRET).update(userId).digest("base64url").slice(0, 32);
}

export async function setSession(userId: string) {
  const jar = await cookies();
  jar.set(COOKIE, `${userId}.${sign(userId)}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function getSessionUserId(): Promise<string | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const i = raw.lastIndexOf(".");
  const id = raw.slice(0, i);
  const sig = raw.slice(i + 1);
  if (!id || sig.length !== 32) return null;
  const ok = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sign(id)));
  return ok ? id : null;
}

export async function getCurrentUser() {
  const id = await getSessionUserId();
  if (!id) return null;
  return db.query.users.findFirst({ where: eq(schema.users.id, id) }).sync() ?? null;
}

/** For pages: redirect to /login (or /onboarding) when needed. */
export async function requireUser({ allowNotOnboarded = false } = {}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.onboarded && !allowNotOnboarded) redirect("/onboarding");
  return user;
}

/** For route handlers / actions: throws a 401-style error instead of redirecting. */
export async function requireUserId(): Promise<string> {
  const id = await getSessionUserId();
  if (!id) throw new UnauthorizedError();
  return id;
}

export class UnauthorizedError extends Error {
  constructor() {
    super("请先登录");
  }
}
