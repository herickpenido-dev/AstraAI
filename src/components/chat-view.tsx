"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowUp, BookmarkPlus, Check, Copy, Square } from "lucide-react";
import { AstraMark } from "./logo";
import { saveMessageAsMemory } from "@/app/(app)/actions";

export type UiMessage = { id: string; role: "user" | "assistant"; content: string; model?: string | null };

const SUGGESTIONS = [
  "Organize minhas prioridades desta semana em ordem de impacto.",
  "Me ajude a estruturar um esboço de sermão sobre esperança.",
  "Quais perguntas devo me fazer antes de um novo aporte?",
  "/lembrar Prefiro respostas com a conclusão primeiro.",
];

export function ChatView({
  conversationId: initialId,
  initialMessages,
  projectId,
  projectName,
  modelLabel,
  greeting,
}: {
  conversationId: string | null;
  initialMessages: UiMessage[];
  projectId: string | null;
  projectName?: string | null;
  modelLabel: string;
  greeting: string;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<UiMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [conversationId, setConversationId] = useState(initialId);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (messages.length > 0) endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [input]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setError(null);
    setInput("");
    setBusy(true);
    const userMsg: UiMessage = { id: crypto.randomUUID(), role: "user", content: message };
    const asstId = crypto.randomUUID();
    setMessages((m) => [...m, userMsg, { id: asstId, role: "assistant", content: "" }]);

    const controller = new AbortController();
    abortRef.current = controller;
    let newId: string | null = null;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, projectId, message }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Erro ${res.status}`);
      }
      newId = res.headers.get("X-Conversation-Id");
      const model = res.headers.get("X-Model");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages((m) => m.map((x) => (x.id === asstId ? { ...x, content: acc, model } : x)));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setError((e as Error).message);
        setMessages((m) => m.filter((x) => x.id !== asstId || x.content));
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
      if (newId && newId !== conversationId) {
        // Conversa nova: só atualiza a URL. Um refresh aqui remontaria a tela e perderia o que está sendo digitado.
        setConversationId(newId);
        window.history.replaceState(null, "", `/chat/${newId}`);
      } else {
        router.refresh();
      }
    }
  }

  const empty = messages.length === 0;

  return (
    <div className="flex h-[calc(100dvh-57px)] flex-col lg:h-dvh">
      <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-8">
        <div className="min-w-0 text-sm text-muted">
          {projectName ? (
            <span>
              Projeto: <span className="font-semibold text-soft">{projectName}</span>
            </span>
          ) : (
            <span>Conversa geral</span>
          )}
        </div>
        <span className="chip">{modelLabel}</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
          {empty ? (
            <div className="pt-[8vh] text-center">
              <div className="flex justify-center">
                <AstraMark size={44} />
              </div>
              <h1 className="mt-5 text-2xl font-bold tracking-tight">{greeting}</h1>
              <p className="mt-2 text-sm text-muted">Em que posso ajudar agora?</p>
              <div className="mx-auto mt-8 grid max-w-2xl gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="card px-4 py-3 text-left text-sm text-muted transition-colors hover:border-line-strong hover:text-soft"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="space-y-6">
              {messages.map((m) => (
                <MessageItem key={m.id} message={m} projectId={projectId} streaming={busy && m === messages.at(-1)} />
              ))}
            </ul>
          )}
          {error && (
            <p role="alert" className="mt-6 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}
          <div ref={endRef} />
        </div>
      </div>

      <div className="border-t border-line bg-night/80 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur sm:px-6">
        <form
          className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-line-strong bg-deep/80 p-2 focus-within:border-electric/60"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <label htmlFor="chat-input" className="sr-only">
            Mensagem para a Astra
          </label>
          <textarea
            id="chat-input"
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder="Escreva para a Astra…  (/lembrar para salvar uma memória)"
            className="max-h-60 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] text-soft placeholder:text-faint focus:outline-none focus-visible:outline-none"
          />
          {busy ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="btn-ghost h-10 w-10 rounded-xl p-0"
              aria-label="Parar resposta"
            >
              <Square size={14} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="btn-primary h-10 w-10 rounded-xl p-0"
              aria-label="Enviar"
            >
              <ArrowUp size={18} />
            </button>
          )}
        </form>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-faint">
          A Astra pode errar. Confira informações importantes — especialmente financeiras, médicas e jurídicas.
        </p>
      </div>
    </div>
  );
}

function MessageItem({ message, projectId, streaming }: { message: UiMessage; projectId: string | null; streaming: boolean }) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  if (message.role === "user") {
    return (
      <li className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-electric/15 px-4 py-2.5 text-[15px] text-soft">
          {message.content}
        </div>
      </li>
    );
  }

  return (
    <li className="flex gap-3">
      <div className="mt-1 shrink-0">
        <AstraMark size={22} />
      </div>
      <div className="min-w-0 flex-1">
        {message.content ? (
          <div className="prose-astra">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
          </div>
        ) : (
          <p className="text-sm text-muted">Pensando…</p>
        )}
        {!streaming && message.content && (
          <div className="mt-2 flex items-center gap-1 text-faint">
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(message.content);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="rounded-md p-1.5 hover:bg-deep hover:text-soft"
              aria-label="Copiar resposta"
              title="Copiar"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
            <button
              disabled={pending || saved}
              onClick={() => {
                const selection = window.getSelection()?.toString().trim();
                const text = selection && message.content.includes(selection) ? selection : message.content;
                startTransition(async () => {
                  await saveMessageAsMemory(text.slice(0, 4000), projectId);
                  setSaved(true);
                });
              }}
              className="rounded-md p-1.5 hover:bg-deep hover:text-soft"
              aria-label="Salvar como memória"
              title="Salvar como memória (selecione um trecho para salvar só ele)"
            >
              {saved ? <Check size={14} className="text-teal" /> : <BookmarkPlus size={14} />}
            </button>
            {message.model && <span className="ml-1 text-[11px]">{message.model}</span>}
          </div>
        )}
      </div>
    </li>
  );
}
