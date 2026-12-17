"use server";

import { timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { decrypt } from "@/lib/auth/crypto";
import { MIN_PASSWORD_LENGTH, dummyHash, hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession, getSession } from "@/lib/auth/session";
import { checkTotp } from "@/lib/auth/totp";

export type FormState = { error?: string } | undefined;

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

async function registerFailure(userId: string) {
  const [u] = await db
    .update(schema.users)
    .set({ failedLogins: sql`${schema.users.failedLogins} + 1` })
    .where(eq(schema.users.id, userId))
    .returning({ failed: schema.users.failedLogins });
  if (u && u.failed >= MAX_ATTEMPTS) {
    await db
      .update(schema.users)
      .set({ lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000), failedLogins: 0 })
      .where(eq(schema.users.id, userId));
    await audit(userId, "auth.bloqueio", { minutos: LOCK_MINUTES });
  }
}

const setupSchema = z
  .object({
    token: z.string().min(1),
    email: z.string().trim().toLowerCase().email("E-mail inválido"),
    password: z.string().min(MIN_PASSWORD_LENGTH, `A senha precisa de ao menos ${MIN_PASSWORD_LENGTH} caracteres`).max(256),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "As senhas não coincidem" });

/** Primeira execução: cria a conta do proprietário. Só funciona enquanto não houver usuários. */
export async function setupOwner(_: FormState, form: FormData): Promise<FormState> {
  const [{ total }] = await db.select({ total: count() }).from(schema.users);
  if (total > 0) return { error: "A conta do proprietário já foi criada. Use a tela de entrada." };

  const parsed = setupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  if (!safeEqual(parsed.data.token, env().SETUP_TOKEN)) {
    await audit(null, "setup.token_invalido");
    return { error: "Token de configuração inválido." };
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const [user] = await db.insert(schema.users).values({ email: parsed.data.email, passwordHash }).returning();
  await db.insert(schema.userSettings).values({ userId: user.id }).onConflictDoNothing();
  await audit(user.id, "setup.conta_criada");
  await createSession(user.id, false);
  redirect("/setup/mfa");
}

async function rotateToFullSession(userId: string) {
  await destroySession();
  await createSession(userId, true);
}

/** Confirma a ativação do MFA (primeiro código do aplicativo autenticador). */
export async function confirmMfaSetup(_: FormState, form: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.user.totpEnabled) redirect("/login/mfa");
  if (!s.user.totpSecretEnc) return { error: "Recarregue a página para gerar o QR code." };

  const result = checkTotp(decrypt(s.user.totpSecretEnc), String(form.get("code") ?? ""), null);
  if (!result.ok) return { error: "Código incorreto. Confira o horário do celular e tente de novo." };

  await db
    .update(schema.users)
    .set({ totpEnabled: true, totpLastStep: result.step })
    .where(eq(schema.users.id, s.user.id));
  await audit(s.user.id, "mfa.ativado");
  await rotateToFullSession(s.user.id);
  redirect("/");
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(256),
});

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  const generic = { error: "E-mail ou senha incorretos." };
  if (!parsed.success) return generic;

  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, parsed.data.email));
  if (!user) {
    await verifyPassword(await dummyHash(), parsed.data.password);
    return generic;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { error: "Acesso temporariamente bloqueado por excesso de tentativas. Aguarde alguns minutos." };
  }
  if (!(await verifyPassword(user.passwordHash, parsed.data.password))) {
    await registerFailure(user.id);
    await audit(user.id, "auth.senha_incorreta");
    return generic;
  }
  await db.update(schema.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, user.id));
  await createSession(user.id, false);
  redirect(user.totpEnabled ? "/login/mfa" : "/setup/mfa");
}

export async function verifyMfa(_: FormState, form: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s) redirect("/login");
  const user = s.user;
  if (!user.totpEnabled || !user.totpSecretEnc) redirect("/setup/mfa");
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { error: "Acesso temporariamente bloqueado por excesso de tentativas." };
  }

  const result = checkTotp(decrypt(user.totpSecretEnc), String(form.get("code") ?? ""), user.totpLastStep);
  if (!result.ok) {
    await registerFailure(user.id);
    await audit(user.id, "auth.mfa_incorreto");
    return { error: "Código inválido ou já utilizado." };
  }
  await db
    .update(schema.users)
    .set({ totpLastStep: result.step, failedLogins: 0 })
    .where(eq(schema.users.id, user.id));
  await audit(user.id, "auth.login");
  await rotateToFullSession(user.id);
  redirect("/");
}

export async function logout() {
  const s = await getSession();
  await destroySession();
  if (s) await audit(s.user.id, "auth.logout");
  redirect("/login");
}
