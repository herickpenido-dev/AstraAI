# AstraAI

Assistente executiva pessoal, estratégica e proativa — com **identidade e memória próprias**, independente do fornecedor de IA.

> Status: **v0.1.0 — MVP (Fase 1)**. Funcional e testado localmente. Ainda não publicado.

![Painel](docs/screenshots/02-painel.png)

## O que já funciona
- Login com senha + **MFA obrigatório**.
- **Chat** com streaming, histórico e Markdown.
- **Memória** em camadas, com controle do que a IA pode ver.
- **Projetos** com contexto próprio.
- **Controle de custos**, com limites diário e mensal.
- **Finanças**: carteira no Brasil, exterior e cripto, importação CSV conferida, metas, aporte e simulador.
- **Instalável no iPhone e no Mac** como aplicativo (ver abaixo).
- Exportação e exclusão de dados (LGPD).
- Modelos Claude Opus 5.5, Sonnet 5.5 e Haiku 5.5 pela API oficial da Anthropic.

Sem chave de API, o app roda em **modo demonstração**: as respostas são simuladas, claramente sinalizadas e sem custo.

## Instalar no iPhone, iPad e Mac
O app precisa estar publicado em um endereço **https** — siga o passo a passo em [`docs/DEPLOY.md`](docs/DEPLOY.md). Depois:
- **iPhone/iPad:** abra o endereço no Safari → botão Compartilhar → **Adicionar à Tela de Início**.
- **Mac (macOS Sonoma ou superior):** abra no Safari → menu Arquivo → **Adicionar ao Dock**.

O app abre em tela cheia, com ícone próprio. Nenhum dado pessoal é guardado no aparelho.

## Rodar localmente

Requisitos: Node.js 22+, pnpm 10+ e PostgreSQL 16+.

```bash
pnpm install
cp .env.example .env.local        # preencha as variáveis (instruções no arquivo)
pnpm db:migrate                   # ou: npx drizzle-kit push (desenvolvimento)
pnpm dev                          # http://localhost:3000
```

No primeiro acesso, abra `/setup`, informe o `SETUP_TOKEN`, crie a conta e ative o MFA no aplicativo autenticador.

## Comandos

| Comando | O que faz |
|---|---|
| `pnpm dev` | Servidor de desenvolvimento |
| `pnpm build && pnpm start` | Build e servidor de produção |
| `pnpm typecheck` / `pnpm lint` | Verificação de tipos / lint |
| `pnpm test` | Testes unitários (Vitest) |
| `node tests/e2e/smoke.mjs <pasta>` | Teste ponta a ponta (Playwright; precisa de `BASE_URL`, `SETUP_TOKEN` e banco vazio) |
| `pnpm db:generate` / `db:migrate` | Gerar / aplicar migrações |

## Documentação
- [docs/PRD.md](docs/PRD.md) — requisitos, análise crítica, mapa de telas, identidade visual
- [ARCHITECTURE.md](ARCHITECTURE.md) — arquitetura e decisões técnicas
- [SECURITY.md](SECURITY.md) — segurança e privacidade
- [COSTS.md](COSTS.md) — custos de infraestrutura e IA
- [ROADMAP.md](ROADMAP.md) · [TASKS.md](TASKS.md) · [CHANGELOG.md](CHANGELOG.md)

## Propriedade
Projeto privado de Herick Cozer Penido. Todos os direitos reservados.
