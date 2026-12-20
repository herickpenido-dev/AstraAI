# Arquitetura — AstraAI

## Decisão principal: um único app full-stack em TypeScript

| Opção avaliada | Prós | Contras | Decisão |
|---|---|---|---|
| **Next.js (frontend + backend) + PostgreSQL** | Uma linguagem, um deploy, tipagem ponta a ponta, custo zero na Vercel | Tarefas longas exigem infraestrutura extra (Fase 4) | ✅ **Escolhida para o MVP** |
| Next.js + FastAPI (Python) | Ecossistema de dados e finanças em Python | Dois deploys, duas linguagens, o dobro da manutenção | Adiada: um serviço Python dedicado pode entrar na Fase 3 se as análises quantitativas exigirem |
| Supabase "completo" (Auth + RLS + Edge Functions) | Muito pronto | Lock-in maior; testes locais exigem Docker | Usar o Supabase **apenas como PostgreSQL gerenciado** |

**Por quê:** para um único usuário, menos peças móveis significam menos falhas, menos custo e manutenção possível por uma pessoa. A arquitetura deixa portas abertas (interface de provedores, banco portátil), sem pagar por isso agora.

## Visão geral

```
Navegador (PWA, modo escuro)
   │  HTTPS · cookie de sessão httpOnly
   ▼
Next.js 16 (App Router) — servidor Node.js
   ├── proxy.ts ............ barreira rápida: sem cookie → /login
   ├── Server Components ... páginas (cada uma valida sessão + MFA)
   ├── Server Actions ...... formulários (CSRF nativo do Next)
   ├── /api/chat ........... streaming · orçamento · memória · alternância de modelos · custos
   └── /api/export ......... portabilidade de dados (LGPD)
        │
        ├── lib/ai ......... orquestração neutra de fornecedor
        │     ├── types.ts      contrato AIProvider
        │     ├── registry.ts   provedores disponíveis + cadeia de alternância
        │     ├── persona.ts    identidade da Astra (prompt de sistema)
        │     ├── pricing.ts    tabela de preços (fonte única)
        │     ├── budget.ts     limites diário/mensal
        │     └── providers/    anthropic.ts · demo.ts · (openai, gemini, local → Fase 2)
        ├── lib/memory ..... seleção de memórias estáveis + busca relevante
        ├── lib/auth ....... Argon2id · sessões · TOTP · AES-256-GCM
        └── lib/db ......... Drizzle ORM
              ▼
PostgreSQL 16 (Supabase/Neon/local) · pgvector disponível para a Fase 2
```

## Fluxo de uma mensagem no chat

1. **Validação:** origem (CSRF), sessão + MFA e corpo da requisição (Zod).
2. **Conversa:** carrega a conversa ou cria uma nova (título = início da mensagem, sem chamada extra de IA).
3. **Comando `/lembrar`:** salva a memória e responde sem chamar IA (custo zero).
4. **Orçamento:** se o limite diário ou mensal foi atingido, responde explicando e não chama a IA.
5. **Contexto:**
   - **Prompt de sistema estável:** identidade, regras, perfil, preferências, projeto e memórias fixadas/pessoais. Fica em cache no provedor (até ~95% mais barato na releitura).
   - **Contexto variável:** memórias relevantes à pergunta, enviadas como mensagem de sistema *depois* da última mensagem, para não invalidar o cache.
   - **Histórico:** até ~80 mil caracteres, os mais recentes primeiro.
6. **Geração:** streaming pelo provedor. Se falhar *antes* do primeiro token por erro recuperável, tenta o próximo modelo da cadeia (Opus → Sonnet → Haiku). O modo demonstração nunca entra como substituto silencioso.
7. **Registro:** mensagem, tokens, custo calculado e latência.

## Memória — modelo de dados

| Campo | Significado |
|---|---|
| `layer` | pessoal · conversacional · projeto · financeira · contextual |
| `kind` | fato · preferência · hipótese · intenção · decisão |
| `sensitivity` | normal · privada · sensível · **restrita** (nunca enviada à IA) |
| `confidence` | 0–1 |
| `shareWithAi` | o usuário decide, memória a memória |
| `pinned` | sempre no contexto |
| `expiresAt` | validade (memórias contextuais) |
| `source` | manual · conversa · importação |

**Seleção para o contexto:** fixadas + camada pessoal (+ memórias do projeto ativo), até ~6 mil caracteres no prompt estável. Depois, até 12 memórias relevantes pela busca textual em português (`to_tsvector('portuguese')`, termos combinados com OU e ordenados por relevância). Memórias expiradas, restritas ou não compartilháveis nunca saem do servidor.

**Fase 2:** coluna `embedding vector(N)` + índice HNSW; busca híbrida (texto + semântica); a Astra *propõe* memórias extraídas das conversas e o usuário confirma.

## Registro de decisões técnicas (ADR resumido)

| # | Data | Decisão | Motivo |
|---|---|---|---|
| 001 | 16/12/2026 | Next.js 16 full-stack em TypeScript | Simplicidade, custo, um só deploy |
| 002 | 16/12/2026 | PostgreSQL + Drizzle ORM, sem RLS do Supabase | Portabilidade; o isolamento por usuário é feito na aplicação (`where userId`) |
| 003 | 16/12/2026 | Autenticação própria (Argon2id + TOTP), sem serviço externo | Um único usuário; zero dependência; MFA obrigatório e testável localmente |
| 004 | 16/12/2026 | Interface `AIProvider` própria, SDKs oficiais por provedor | Independência de fornecedor sem camadas de terceiros |
| 005 | 16/12/2026 | Modelo padrão Claude Opus 5.5, profundidade média | Qualidade máxima; o usuário pode trocar em Configurações |
| 006 | 16/12/2026 | Busca textual em vez de embeddings no MVP | Custo zero e sem provedor extra; a interface já prevê a busca semântica |
| 007 | 16/12/2026 | `cacheComponents` do Next desativado; todas as rotas dinâmicas | App 100% privado: nada pode ser pré-renderizado |
| 008 | 16/12/2026 | Fallback de recusa no servidor da Anthropic (`fallbacks: "default"`) | Se o modelo recusar por política, a própria API tenta um modelo alternativo |
| 009 | 20/12/2026 | Carteira em um documento JSONB por usuário (`finance_states`) com revisão otimista | Reaproveita o núcleo puro da v0.5; importações atômicas; normalizar em tabelas quando houver cotações automáticas e histórico de preços |
| 010 | 20/12/2026 | iOS e macOS via PWA (Safari → Adicionar à Tela de Início / ao Dock) antes de app nativo | Custo zero, sem conta Apple Developer, um único código; app nativo (Expo) só se notificações/recursos nativos exigirem |
| 011 | 20/12/2026 | Service worker sem cache de páginas ou API | Dados financeiros e pessoais nunca ficam armazenados no aparelho |

## Estrutura do repositório

```
astraai/
├── src/
│   ├── app/
│   │   ├── (auth)/         setup, login, MFA, actions de autenticação
│   │   ├── (app)/          telas protegidas + actions
│   │   ├── api/chat/       streaming
│   │   └── api/export/     exportação LGPD
│   ├── components/         UI (chat, sidebar, formulários, logo)
│   ├── lib/                ai/, auth/, db/, memory/, utilitários
│   └── proxy.ts            barreira de autenticação
├── tests/unit/             Vitest (lógica central)
├── tests/e2e/smoke.mjs     Playwright (20 verificações ponta a ponta)
├── docs/PRD.md             requisitos, análise crítica, mapa de telas, identidade visual
└── *.md                    documentação permanente
```
