# Roadmap — AstraAI

Regra de ouro: **uma fase só começa quando a anterior estiver em uso diário real.**

## ✅ Fase 1 — MVP (em finalização)
Identidade visual · autenticação com MFA · chat com streaming · Anthropic (Opus/Sonnet/Haiku) · alternância de modelos · histórico · memória em camadas · projetos · configurações · controle de custos · exportação/exclusão (LGPD) · interface responsiva/PWA.

### Fase 1.1 — Publicação (próximo passo, ~1 semana)
- Teste com chave real da Anthropic.
- Publicação: Vercel + Supabase, com domínio.
- Códigos de recuperação do MFA.
- Backup diário automático e criptografado.
- Rate limit por IP na borda.
- Migrações versionadas (`drizzle-kit generate`).

## Fase 2 — Inteligência (~4–6 semanas)
- Provedores OpenAI e Gemini (mesma interface).
- Roteamento automático por complexidade e comparação/segunda opinião.
- Pesquisa na web (ferramenta nativa da Anthropic) com fontes citadas.
- Upload e análise de PDFs e documentos.
- Embeddings + pgvector: busca híbrida de memórias.
- A Astra **propõe** memórias; o usuário confirma.
- Especialistas: Invest, Pastoral & Theology, Dev.
- CSP estrita e observabilidade (logs de erro).

## Fase 3 — Investimentos (~6 semanas)
- Carteira manual + importação de planilha/CSV.
- Cálculos determinísticos: preço médio, rentabilidade, dividendos, alocação, exposição cambial.
- Cotações com atraso de fonte autorizada; PTAX/SGS do Banco Central.
- IBKR via Flex Query (somente leitura).
- Radar diário e lista de observação.

## Fase 4 — Automação (~4–6 semanas)
- Agendador com registro de execução e prevenção de duplicidade.
- Resumo matinal, radar pré-mercado, fechamento, relatório semanal.
- Google Calendar/Gmail/Drive (OAuth, escopos mínimos).
- Notificações: PWA push + Telegram; horários silenciosos; respeito ao sábado.

## Fase 5 — Experiência avançada
App móvel (Flutter), voz, Apple Health (via app nativo), personalização avançada.

## Fase 6 — Expansão comercial (decisão estratégica futura)
Multiusuário, planos, cobrança, infraestrutura escalável, revisão jurídica (LGPD como controlador).
