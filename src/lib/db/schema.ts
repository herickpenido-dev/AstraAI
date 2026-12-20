import {
  pgTable, pgEnum, uuid, text, timestamp, boolean, integer, numeric, real, jsonb, index, uniqueIndex,
} from "drizzle-orm/pg-core";
import type { FinanceState } from "@/lib/finance/core";

const ts = (name: string) => timestamp(name, { withTimezone: true });
const created = () => ts("created_at").notNull().defaultNow();
const updated = () => ts("updated_at").notNull().defaultNow();

// ── Identidade e acesso ────────────────────────────────────────────
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  totpSecretEnc: text("totp_secret_enc"),
  totpEnabled: boolean("totp_enabled").notNull().default(false),
  totpLastStep: integer("totp_last_step"),
  failedLogins: integer("failed_logins").notNull().default(0),
  lockedUntil: ts("locked_until"),
  createdAt: created(),
}, (t) => [uniqueIndex("users_email_idx").on(t.email)]);

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // SHA-256 do token; o token em si nunca é salvo
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  mfaVerified: boolean("mfa_verified").notNull().default(false),
  userAgent: text("user_agent"),
  ip: text("ip"),
  createdAt: created(),
  expiresAt: ts("expires_at").notNull(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull().default(""),
  preferredAddress: text("preferred_address").notNull().default(""),
  timezone: text("timezone").notNull().default("America/Sao_Paulo"),
  about: text("about").notNull().default(""),
  personaNotes: text("persona_notes").notNull().default(""),
  defaultModel: text("default_model").notNull().default("claude-opus-5-5"),
  effort: text("effort").notNull().default("medium"),
  dailyBudgetUsd: numeric("daily_budget_usd", { precision: 10, scale: 2 }).notNull().default("2.00"),
  monthlyBudgetUsd: numeric("monthly_budget_usd", { precision: 10, scale: 2 }).notNull().default("30.00"),
  sabbathMode: boolean("sabbath_mode").notNull().default(true),
  updatedAt: updated(),
});

// ── Projetos e conversas ───────────────────────────────────────────
export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  instructions: text("instructions").notNull().default(""),
  status: text("status").notNull().default("ativo"), // ativo | pausado | concluido
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [index("projects_user_idx").on(t.userId)]);

export const conversations = pgTable("conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  title: text("title").notNull().default("Nova conversa"),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [index("conversations_user_idx").on(t.userId, t.updatedAt)]);

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(), // user | assistant
  content: text("content").notNull(),
  provider: text("provider"),
  model: text("model"),
  status: text("status").notNull().default("ok"), // ok | erro
  createdAt: created(),
}, (t) => [index("messages_conv_idx").on(t.conversationId, t.createdAt)]);

// ── Memória ────────────────────────────────────────────────────────
export const memoryLayer = pgEnum("memory_layer", ["pessoal", "conversacional", "projeto", "financeira", "contextual"]);
export const memoryKind = pgEnum("memory_kind", ["fato", "preferencia", "hipotese", "intencao", "decisao"]);
export const sensitivity = pgEnum("sensitivity", ["normal", "privada", "sensivel", "restrita"]);

export const memories = pgTable("memories", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
  layer: memoryLayer("layer").notNull().default("pessoal"),
  kind: memoryKind("kind").notNull().default("fato"),
  content: text("content").notNull(),
  source: text("source").notNull().default("manual"), // manual | conversa | importacao
  confidence: real("confidence").notNull().default(1),
  sensitivity: sensitivity("sensitivity").notNull().default("normal"),
  shareWithAi: boolean("share_with_ai").notNull().default(true),
  pinned: boolean("pinned").notNull().default(false),
  expiresAt: ts("expires_at"),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [index("memories_user_idx").on(t.userId, t.layer)]);

// ── Custos e auditoria ─────────────────────────────────────────────
export const usageEvents = pgTable("usage_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  conversationId: uuid("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  purpose: text("purpose").notNull().default("chat"),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
  cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
  costUsd: numeric("cost_usd", { precision: 12, scale: 6 }).notNull().default("0"),
  latencyMs: integer("latency_ms"),
  ok: boolean("ok").notNull().default(true),
  createdAt: created(),
}, (t) => [index("usage_user_idx").on(t.userId, t.createdAt)]);

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  action: text("action").notNull(),
  detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
  ip: text("ip"),
  createdAt: created(),
}, (t) => [index("audit_user_idx").on(t.userId, t.createdAt)]);

// ── Finanças ───────────────────────────────────────────────────────
// Carteira inteira em um documento por usuário: as importações são atômicas
// (tudo ou nada) e `rev` impede que duas abas sobrescrevam uma à outra.
export const financeStates = pgTable("finance_states", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  state: jsonb("state").$type<FinanceState>().notNull(),
  rev: integer("rev").notNull().default(0),
  updatedAt: updated(),
});
