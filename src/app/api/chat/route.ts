import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { userFromRequest } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings";
import { audit } from "@/lib/audit";
import { buildSystemPrompt } from "@/lib/ai/persona";
import { budgetStatus } from "@/lib/ai/budget";
import { costUsd } from "@/lib/ai/pricing";
import { fallbackChain, providerForModel, resolveModel } from "@/lib/ai/registry";
import { ProviderError, type ChatTurn, type Effort, type Usage } from "@/lib/ai/types";
import { relevantMemories, stableMemories } from "@/lib/memory/service";
import { usd } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({
  conversationId: z.string().uuid().nullish(),
  projectId: z.string().uuid().nullish(),
  message: z.string().trim().min(1).max(32_000),
});

const HISTORY_CHAR_LIMIT = 80_000;
const MAX_OUTPUT_TOKENS = 16_000;

function json(status: number, error: string) {
  return Response.json({ error }, { status });
}

/** Mantém as mensagens mais recentes dentro do limite e garante que a primeira seja do usuário. */
function trimHistory(turns: ChatTurn[]): ChatTurn[] {
  let total = 0;
  const kept: ChatTurn[] = [];
  for (let i = turns.length - 1; i >= 0; i--) {
    total += turns[i].content.length;
    if (total > HISTORY_CHAR_LIMIT && kept.length > 0) break;
    kept.unshift(turns[i]);
  }
  while (kept.length && kept[0].role !== "user") kept.shift();
  // A API exige alternância user/assistant: funde mensagens consecutivas do mesmo papel.
  const merged: ChatTurn[] = [];
  for (const t of kept) {
    const prev = merged.at(-1);
    if (prev && prev.role === t.role) prev.content += `\n\n${t.content}`;
    else merged.push({ ...t });
  }
  return merged;
}

export async function POST(request: Request) {
  // Proteção CSRF: só aceita requisições da própria origem.
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return json(403, "Origem não permitida");

  const user = await userFromRequest();
  if (!user) return json(401, "Não autenticado");

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, "Requisição inválida");
  const { message } = parsed.data;

  const settings = await getSettings(user.id);

  // ── Conversa (existente ou nova) ────────────────────────────────
  let conversation: typeof schema.conversations.$inferSelect | undefined;
  if (parsed.data.conversationId) {
    [conversation] = await db
      .select()
      .from(schema.conversations)
      .where(and(eq(schema.conversations.id, parsed.data.conversationId), eq(schema.conversations.userId, user.id)));
    if (!conversation) return json(404, "Conversa não encontrada");
  }
  let project: typeof schema.projects.$inferSelect | undefined;
  const projectId = conversation?.projectId ?? parsed.data.projectId ?? null;
  if (projectId) {
    [project] = await db
      .select()
      .from(schema.projects)
      .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, user.id)));
    if (!project) return json(404, "Projeto não encontrado");
  }
  if (!conversation) {
    const title = message.replace(/\s+/g, " ").slice(0, 70) + (message.length > 70 ? "…" : "");
    [conversation] = await db
      .insert(schema.conversations)
      .values({ userId: user.id, projectId: project?.id ?? null, title })
      .returning();
  }
  const conversationId = conversation.id;

  const history = await db
    .select({ role: schema.messages.role, content: schema.messages.content, status: schema.messages.status })
    .from(schema.messages)
    .where(eq(schema.messages.conversationId, conversationId))
    .orderBy(asc(schema.messages.createdAt));

  await db.insert(schema.messages).values({ conversationId, role: "user", content: message });
  await db.update(schema.conversations).set({ updatedAt: new Date() }).where(eq(schema.conversations.id, conversationId));

  const encoder = new TextEncoder();
  const headers = {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Conversation-Id": conversationId,
  };

  // ── Comando /lembrar: salva memória sem chamar IA (custo zero) ───
  const remember = message.match(/^\/lembrar\s+([\s\S]+)/i);
  if (remember) {
    const content = remember[1].trim().slice(0, 4000);
    await db.insert(schema.memories).values({
      userId: user.id,
      projectId: project?.id ?? null,
      layer: project ? "projeto" : "pessoal",
      kind: "fato",
      source: "conversa",
      content,
    });
    const reply = `Memória registrada${project ? ` no projeto **${project.name}**` : ""}:\n\n> ${content}\n\nVocê pode revisar, editar ou excluir em **Memória**.`;
    await db.insert(schema.messages).values({ conversationId, role: "assistant", content: reply, provider: "astra", model: "comando" });
    await audit(user.id, "memoria.criada_por_comando");
    return new Response(reply, { headers: { ...headers, "X-Model": "comando" } });
  }

  // ── Orçamento ───────────────────────────────────────────────────
  const budget = await budgetStatus(
    user.id,
    settings.timezone,
    Number(settings.dailyBudgetUsd),
    Number(settings.monthlyBudgetUsd),
  );
  const preferred = resolveModel(settings.defaultModel);
  const chain = preferred ? fallbackChain(preferred) : [];
  if (chain.length === 0) {
    const reply = "Nenhum provedor de IA está configurado. Defina `ANTHROPIC_API_KEY` no servidor.";
    await db.insert(schema.messages).values({ conversationId, role: "assistant", content: reply, status: "erro" });
    return new Response(reply, { headers });
  }
  if (budget.blocked && chain[0] !== "astra-demo") {
    const reply = `Limite de orçamento ${budget.reason} atingido (gasto: ${usd(budget.reason === "diário" ? budget.today : budget.thisMonth)}). Ajuste os limites em **Configurações** se quiser continuar.`;
    await db.insert(schema.messages).values({ conversationId, role: "assistant", content: reply, status: "erro" });
    return new Response(reply, { headers });
  }

  // ── Contexto da Astra ───────────────────────────────────────────
  const stable = await stableMemories(user.id, project?.id ?? null);
  const system = buildSystemPrompt({
    displayName: settings.displayName,
    preferredAddress: settings.preferredAddress,
    timezone: settings.timezone,
    about: settings.about,
    personaNotes: settings.personaNotes,
    sabbathMode: settings.sabbathMode,
    projectName: project?.name,
    projectInstructions: project?.instructions,
    stableMemories: stable.block,
  });
  const relevant = await relevantMemories(user.id, message, stable.ids);
  const turns = trimHistory([
    ...history.filter((h) => h.status === "ok").map((h) => ({ role: h.role as ChatTurn["role"], content: h.content })),
    { role: "user", content: message },
  ]);

  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let text = "";
      let started = false;
      let usage: Usage | null = null;
      let servedModel = chain[0];
      let provider = "";
      let errorMessage: string | null = null;
      const t0 = Date.now();
      // Se o cliente desconectar, a geração é interrompida (economia) e a resposta parcial ainda é registrada.
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          /* cliente desconectado */
        }
      };

      for (const model of chain) {
        const p = providerForModel(model);
        if (!p) continue;
        provider = p.id;
        servedModel = model;
        try {
          for await (const ev of p.stream({
            model,
            system,
            messages: turns,
            context: relevant || undefined,
            effort: (settings.effort as Effort) ?? "medium",
            maxTokens: MAX_OUTPUT_TOKENS,
            signal: abort.signal,
          })) {
            if (ev.type === "text") {
              started = true;
              text += ev.text;
              send(ev.text);
            } else {
              usage = ev.usage;
              servedModel = ev.model || model;
            }
          }
          errorMessage = null;
          break;
        } catch (err) {
          const msg = err instanceof ProviderError ? err.message : "Erro inesperado ao gerar a resposta.";
          if (!(err instanceof ProviderError)) console.error("[chat]", err);
          errorMessage = msg;
          await db.insert(schema.usageEvents).values({
            userId: user.id, conversationId, provider, model, ok: false, latencyMs: Date.now() - t0,
          });
          // Só tenta outro modelo se nada foi exibido ainda e o erro permitir nova tentativa.
          if (started || abort.signal.aborted || !(err instanceof ProviderError && err.retryable)) break;
        }
      }

      if (errorMessage) {
        const note = `${text ? "\n\n" : ""}⚠️ ${errorMessage}`;
        text += note;
        send(note);
      }

      const cost = usage ? costUsd(servedModel, usage) : 0;
      await db.insert(schema.messages).values({
        conversationId,
        role: "assistant",
        content: text || "(sem resposta)",
        provider,
        model: servedModel,
        status: errorMessage && !started ? "erro" : "ok",
      });
      if (usage) {
        await db.insert(schema.usageEvents).values({
          userId: user.id,
          conversationId,
          provider,
          model: servedModel,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          cacheReadTokens: usage.cacheReadTokens,
          cacheWriteTokens: usage.cacheWriteTokens,
          costUsd: cost.toFixed(6),
          latencyMs: Date.now() - t0,
        });
      }
      try {
        controller.close();
      } catch {
        /* já encerrado */
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, { headers: { ...headers, "X-Model": chain[0] } });
}
