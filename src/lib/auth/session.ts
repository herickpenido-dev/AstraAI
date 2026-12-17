import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "../db";
import { env } from "../env";
import { randomToken, sha256 } from "./crypto";

export const SESSION_COOKIE = "astra_session";
const SESSION_DAYS = 14;
const PENDING_MFA_MINUTES = 10;

export async function clientInfo() {
  const h = await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  };
}

export async function createSession(userId: string, mfaVerified: boolean) {
  const token = randomToken();
  const { ip, userAgent } = await clientInfo();
  const ttl = mfaVerified ? SESSION_DAYS * 86400_000 : PENDING_MFA_MINUTES * 60_000;
  const expiresAt = new Date(Date.now() + ttl);
  await db.insert(schema.sessions).values({ id: sha256(token), userId, mfaVerified, ip, userAgent, expiresAt });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env().NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)));
  jar.delete(SESSION_COOKIE);
}

/** Sessão atual (cacheada por requisição). Não exige MFA. */
export const getSession = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({ session: schema.sessions, user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, sha256(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0] ?? null;
});

/** Exige sessão completa (senha + MFA). Usar em toda página e ação protegida. */
export async function requireUser() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.user.totpEnabled) redirect("/setup/mfa");
  if (!s.session.mfaVerified) redirect("/login/mfa");
  return s.user;
}

/** Versão para Route Handlers: devolve null em vez de redirecionar. */
export async function userFromRequest() {
  const s = await getSession();
  if (!s || !s.user.totpEnabled || !s.session.mfaVerified) return null;
  return s.user;
}
