# CLAUDE.md — guia para agentes neste repositório

@AGENTS.md

## Projeto
AstraAI: assistente executiva pessoal. Next.js 16 (App Router) full-stack, TypeScript, Tailwind 4, Drizzle ORM + PostgreSQL 16. Idioma da interface e da documentação: **português brasileiro**.

## Comandos
- `pnpm typecheck && pnpm lint && pnpm test` antes de concluir qualquer tarefa.
- `pnpm build` para validar a produção. Todas as rotas devem aparecer como `ƒ` (dinâmicas).
- E2E: servidor rodando + banco vazio → `NODE_PATH=$(npm root -g) BASE_URL=http://localhost:3000 SETUP_TOKEN=... node tests/e2e/smoke.mjs docs/screenshots`.
- Esquema do banco: editar `src/lib/db/schema.ts` → `pnpm db:generate` → `pnpm db:migrate`.

## Regras do código
- **Toda página protegida chama `requireUser()`**; toda rota de API usa `userFromRequest()`; toda consulta filtra por `userId`.
- Server Actions ficam em `src/app/(app)/actions.ts`, `src/app/(app)/financas/actions.ts` e `src/app/(auth)/actions.ts`, sempre validando com Zod.
- Finanças: lógica pura em `src/lib/finance/` (testada em `tests/unit/finance.test.ts`); persistência só por `updateFinance()`.
- Service worker (`public/sw.js`) nunca guarda páginas ou respostas de API em cache.
- Chaves e segredos só em `src/lib/env.ts` (servidor). Nunca usar `NEXT_PUBLIC_` para segredos.
- Novos provedores de IA: implementar `AIProvider` (`src/lib/ai/types.ts`) e registrar em `registry.ts`. Preços só em `pricing.ts`.
- Conteúdo externo ou do usuário que entra no prompt passa por `escapeXml` e vai delimitado por tags.
- Valores financeiros: cálculo determinístico no código; a IA só interpreta. Nunca deixar o modelo "inventar" números.
- Nada simulado se passando por real: dados de demonstração precisam ser rotulados na interface.
- Next 16: `proxy.ts` (não `middleware.ts`); `cookies()`, `headers()`, `params` e `searchParams` são assíncronos.
- Tailwind 4: classes reutilizáveis com `@utility` em `globals.css` (não `@layer components`).
- Formulários: `ActionForm`/`AuthForm` fazem envio manual para o React 19 não limpar os campos em caso de erro.

## Documentação viva
Ao concluir uma etapa, atualizar `CHANGELOG.md`, `TASKS.md` e, se houver decisão técnica, a tabela ADR em `ARCHITECTURE.md`.
