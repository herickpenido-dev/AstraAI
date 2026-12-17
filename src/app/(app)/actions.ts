"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireUser, destroySession, getSession } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/password";
import { availableModels } from "@/lib/ai/registry";
import { sha256 } from "@/lib/auth/crypto";
import { cookies } from "next/headers";

export type ActionState = { error?: string; ok?: string } | undefined;

const uuid = z.string().uuid();
const optionalUuid = z
  .string()
  .optional()
  .transform((v) => (v && v.length ? v : null))
  .pipe(z.string().uuid().nullable());

// ── Memória ─────────────────────────────────────────────────────────
const memorySchema = z.object({
  content: z.string().trim().min(2, "Escreva o conteúdo da memória").max(4000),
  layer: z.enum(["pessoal", "conversacional", "projeto", "financeira", "contextual"]),
  kind: z.enum(["fato", "preferencia", "hipotese", "intencao", "decisao"]),
  sensitivity: z.enum(["normal", "privada", "sensivel", "restrita"]),
  confidence: z.coerce.number().min(0).max(1),
  projectId: optionalUuid,
  expiresAt: z
    .string()
    .optional()
    .transform((v) => (v ? new Date(`${v}T23:59:59`) : null)),
  shareWithAi: z.literal("on").optional(),
  pinned: z.literal("on").optional(),
});

function readMemory(form: FormData) {
  return memorySchema.safeParse({
    content: form.get("content"),
    layer: form.get("layer"),
    kind: form.get("kind"),
    sensitivity: form.get("sensitivity"),
    confidence: form.get("confidence") ?? "1",
    projectId: form.get("projectId") ?? "",
    expiresAt: form.get("expiresAt") || undefined,
    shareWithAi: form.get("shareWithAi") ?? undefined,
    pinned: form.get("pinned") ?? undefined,
  });
}

async function ownsProject(userId: string, projectId: string | null) {
  if (!projectId) return true;
  const [p] = await db
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)));
  return Boolean(p);
}

export async function createMemory(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = readMemory(form);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  if (!(await ownsProject(user.id, d.projectId))) return { error: "Projeto inválido" };
  await db.insert(schema.memories).values({
    userId: user.id,
    content: d.content,
    layer: d.layer,
    kind: d.kind,
    sensitivity: d.sensitivity,
    confidence: d.confidence,
    projectId: d.projectId,
    expiresAt: d.expiresAt,
    shareWithAi: d.sensitivity === "restrita" ? false : Boolean(d.shareWithAi),
    pinned: Boolean(d.pinned),
    source: "manual",
  });
  await audit(user.id, "memoria.criada");
  revalidatePath("/memoria");
  return { ok: "Memória salva." };
}

export async function updateMemory(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = uuid.safeParse(form.get("id"));
  const parsed = readMemory(form);
  if (!id.success || !parsed.success) return { error: parsed.error?.issues[0]?.message ?? "Dados inválidos" };
  const d = parsed.data;
  if (!(await ownsProject(user.id, d.projectId))) return { error: "Projeto inválido" };
  await db
    .update(schema.memories)
    .set({
      content: d.content,
      layer: d.layer,
      kind: d.kind,
      sensitivity: d.sensitivity,
      confidence: d.confidence,
      projectId: d.projectId,
      expiresAt: d.expiresAt,
      shareWithAi: d.sensitivity === "restrita" ? false : Boolean(d.shareWithAi),
      pinned: Boolean(d.pinned),
      updatedAt: new Date(),
    })
    .where(and(eq(schema.memories.id, id.data), eq(schema.memories.userId, user.id)));
  await audit(user.id, "memoria.editada");
  revalidatePath("/memoria");
  return { ok: "Memória atualizada." };
}

export async function deleteMemory(form: FormData) {
  const user = await requireUser();
  const id = uuid.parse(form.get("id"));
  await db.delete(schema.memories).where(and(eq(schema.memories.id, id), eq(schema.memories.userId, user.id)));
  await audit(user.id, "memoria.excluida");
  revalidatePath("/memoria");
}

/** Salva o trecho de uma mensagem do chat como memória (origem: conversa). */
export async function saveMessageAsMemory(content: string, projectId: string | null) {
  const user = await requireUser();
  const text = z.string().trim().min(2).max(4000).parse(content);
  const pid = projectId && (await ownsProject(user.id, projectId)) ? projectId : null;
  await db.insert(schema.memories).values({
    userId: user.id,
    content: text,
    layer: pid ? "projeto" : "conversacional",
    kind: "fato",
    source: "conversa",
    confidence: 0.8,
    projectId: pid,
  });
  await audit(user.id, "memoria.criada_do_chat");
  revalidatePath("/memoria");
}

const importSchema = z.object({
  memories: z
    .array(
      z.object({
        content: z.string().min(2).max(4000),
        layer: memorySchema.shape.layer.default("pessoal"),
        kind: memorySchema.shape.kind.default("fato"),
        sensitivity: memorySchema.shape.sensitivity.default("normal"),
        confidence: z.number().min(0).max(1).default(1),
        shareWithAi: z.boolean().default(true),
        pinned: z.boolean().default(false),
      }),
    )
    .max(2000),
});

export async function importMemories(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Selecione um arquivo JSON." };
  if (file.size > 2_000_000) return { error: "Arquivo muito grande (máx. 2 MB)." };
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return { error: "O arquivo não é um JSON válido." };
  }
  const parsed = importSchema.safeParse(data);
  if (!parsed.success) return { error: "Formato inválido. Use o mesmo formato da exportação." };
  if (parsed.data.memories.length === 0) return { error: "Nenhuma memória no arquivo." };
  await db.insert(schema.memories).values(
    parsed.data.memories.map((m) => ({
      ...m,
      shareWithAi: m.sensitivity === "restrita" ? false : m.shareWithAi,
      userId: user.id,
      source: "importacao",
    })),
  );
  await audit(user.id, "memoria.importacao", { quantidade: parsed.data.memories.length });
  revalidatePath("/memoria");
  return { ok: `${parsed.data.memories.length} memória(s) importada(s).` };
}

// ── Projetos ────────────────────────────────────────────────────────
const projectSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome ao projeto").max(120),
  description: z.string().trim().max(2000).default(""),
  instructions: z.string().trim().max(8000).default(""),
  status: z.enum(["ativo", "pausado", "concluido"]).default("ativo"),
});

export async function createProject(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = projectSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const [p] = await db.insert(schema.projects).values({ ...parsed.data, userId: user.id }).returning();
  await audit(user.id, "projeto.criado");
  redirect(`/projetos/${p.id}`);
}

export async function updateProject(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = uuid.safeParse(form.get("id"));
  const parsed = projectSchema.safeParse(Object.fromEntries(form));
  if (!id.success || !parsed.success) return { error: parsed.error?.issues[0]?.message ?? "Dados inválidos" };
  await db
    .update(schema.projects)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(schema.projects.id, id.data), eq(schema.projects.userId, user.id)));
  revalidatePath(`/projetos/${id.data}`);
  return { ok: "Projeto atualizado." };
}

export async function deleteProject(form: FormData) {
  const user = await requireUser();
  const id = uuid.parse(form.get("id"));
  await db.delete(schema.projects).where(and(eq(schema.projects.id, id), eq(schema.projects.userId, user.id)));
  await audit(user.id, "projeto.excluido");
  redirect("/projetos");
}

// ── Conversas ───────────────────────────────────────────────────────
export async function renameConversation(form: FormData) {
  const user = await requireUser();
  const id = uuid.parse(form.get("id"));
  const title = z.string().trim().min(1).max(120).parse(form.get("title"));
  await db
    .update(schema.conversations)
    .set({ title })
    .where(and(eq(schema.conversations.id, id), eq(schema.conversations.userId, user.id)));
  revalidatePath("/conversas");
}

export async function deleteConversation(form: FormData) {
  const user = await requireUser();
  const id = uuid.parse(form.get("id"));
  await db
    .delete(schema.conversations)
    .where(and(eq(schema.conversations.id, id), eq(schema.conversations.userId, user.id)));
  await audit(user.id, "conversa.excluida");
  revalidatePath("/conversas");
  if (form.get("redirect") === "1") redirect("/conversas");
}

// ── Configurações ───────────────────────────────────────────────────
const settingsSchema = z.object({
  displayName: z.string().trim().max(120).default(""),
  preferredAddress: z.string().trim().max(60).default(""),
  timezone: z.string().trim().refine((tz) => {
    try {
      new Intl.DateTimeFormat("pt-BR", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Fuso horário inválido"),
  about: z.string().trim().max(6000).default(""),
  personaNotes: z.string().trim().max(3000).default(""),
  defaultModel: z.string(),
  effort: z.enum(["low", "medium", "high"]),
  dailyBudgetUsd: z.coerce.number().min(0).max(1000),
  monthlyBudgetUsd: z.coerce.number().min(0).max(10000),
  sabbathMode: z.literal("on").optional(),
});

export async function saveSettings(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = settingsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  if (!availableModels().some((m) => m.id === d.defaultModel)) return { error: "Modelo indisponível" };
  const values = {
    displayName: d.displayName,
    preferredAddress: d.preferredAddress,
    timezone: d.timezone,
    about: d.about,
    personaNotes: d.personaNotes,
    defaultModel: d.defaultModel,
    effort: d.effort,
    dailyBudgetUsd: d.dailyBudgetUsd.toFixed(2),
    monthlyBudgetUsd: d.monthlyBudgetUsd.toFixed(2),
    sabbathMode: Boolean(d.sabbathMode),
    updatedAt: new Date(),
  };
  await db
    .insert(schema.userSettings)
    .values({ userId: user.id, ...values })
    .onConflictDoUpdate({ target: schema.userSettings.userId, set: values });
  await audit(user.id, "configuracoes.salvas", { modelo: d.defaultModel });
  revalidatePath("/", "layout");
  return { ok: "Configurações salvas." };
}

export async function revokeOtherSessions() {
  const user = await requireUser();
  const token = (await cookies()).get("astra_session")?.value ?? "";
  await db
    .delete(schema.sessions)
    .where(and(eq(schema.sessions.userId, user.id), ne(schema.sessions.id, sha256(token))));
  await audit(user.id, "sessoes.revogadas");
  revalidatePath("/configuracoes");
}

/** Exclusão definitiva da conta e de todos os dados (LGPD). Exige senha e confirmação digitada. */
export async function deleteAccount(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (form.get("confirm") !== "EXCLUIR") return { error: "Digite EXCLUIR para confirmar." };
  if (!(await verifyPassword(user.passwordHash, String(form.get("password") ?? "")))) {
    return { error: "Senha incorreta." };
  }
  const s = await getSession();
  await destroySession();
  await db.delete(schema.auditLog).where(eq(schema.auditLog.userId, user.id));
  await db.delete(schema.users).where(eq(schema.users.id, user.id));
  console.info("[conta] excluída", s?.user.id);
  redirect("/setup");
}
