# Custos — AstraAI

> Referência: 16/12/2026. Os preços da Anthropic vêm da tabela oficial (nov/2026). Os de hospedagem vêm das páginas da Supabase e da Vercel, conferidos nesta data. **Confirme antes de contratar.**

## 1. Desenvolvimento (agora)

| Item | Custo |
|---|---|
| Desenvolvimento local, testes, banco local | **US$ 0** |
| Chave da API Anthropic para testes reais | Pré-pago; sugiro um crédito inicial de US$ 10–20 com limite de gasto configurado no Console |

Nenhum serviço pago foi contratado.

## 2. Infraestrutura em produção (uso pessoal)

| Serviço | Plano | Custo/mês | Observações |
|---|---|---|---|
| Vercel (hospedagem) | Hobby | **US$ 0** | Permitido só para uso pessoal e **não comercial**. Na Fase 6 (comercial), migrar para o Pro. |
| Supabase (PostgreSQL + pgvector) | Free | **US$ 0** | 500 MB de banco. ⚠️ **Pausa o projeto após 1 semana sem atividade** e **não tem backup automático**. |
| Supabase | Pro | US$ 25 | Backups diários (7 dias), sem pausa. Recomendado quando houver dados que você não pode perder. |
| Domínio próprio (opcional) | — | ~US$ 1–2 | Ex.: astra.seudominio.com.br |

**Recomendação:** começar com **Vercel Hobby + Supabase Free + backup diário próprio** (exportação automática criptografada, ver TASKS.md). Assim o custo de infraestrutura fica em US$ 0. Migrar para o Supabase Pro (US$ 25) quando o volume de memórias e finanças justificar.

## 3. Inteligência artificial (custo variável)

Preços por 1 milhão de tokens (entrada / saída / leitura de cache):

| Modelo | Entrada | Saída | Cache |
|---|---|---|---|
| Claude Opus 5.5 | US$ 4,00 | US$ 20,00 | US$ 0,20 |
| Claude Sonnet 5.5 | US$ 2,00 | US$ 10,00 | US$ 0,10 |
| Claude Haiku 5.5 | US$ 0,10 | US$ 0,50 | ~US$ 0,01 (estimado) |

### Estimativa por mensagem (conversa típica)
Premissas: ~8 mil tokens de entrada (6 mil em cache), ~1,2 mil de saída incluindo o raciocínio. **São estimativas**; o custo real aparece em **Consumo e custos**.

| Modelo | Custo por mensagem | 30 msgs/dia → mês |
|---|---|---|
| Opus 5.5 | ~US$ 0,04 | **~US$ 36** |
| Sonnet 5.5 | ~US$ 0,02 | **~US$ 18** |
| Haiku 5.5 | ~US$ 0,001 | **~US$ 1–2** |
| Roteamento automático (Fase 2: 70% Sonnet · 20% Haiku · 10% Opus) | — | **~US$ 15** |

### Controles já implementados
- Limite diário (padrão US$ 2) e mensal (padrão US$ 30), com bloqueio automático.
- Cache de prompt: o prefixo estável é relido a ~5% do preço.
- Memórias relevantes enviadas depois da última mensagem, para preservar o cache.
- Comando `/lembrar` sem chamada de IA.
- Título da conversa sem chamada extra de IA.
- Painel com custo por dia, por modelo e projeção mensal.

## 4. Projeção total (uso pessoal)

| Cenário | Infra | IA | Total/mês |
|---|---|---|---|
| Econômico (Sonnet/Haiku, infra gratuita) | US$ 0 | ~US$ 10–18 | **~US$ 10–18** |
| Recomendado (roteamento, infra gratuita + backup próprio) | US$ 0 | ~US$ 15–20 | **~US$ 15–20** |
| Premium (Opus padrão, Supabase Pro) | US$ 25 | ~US$ 36 | **~US$ 61** |

Fases futuras com possíveis custos extras (sempre com autorização prévia): embeddings (centavos/mês), pesquisa na web (cobrada por busca), dados de mercado licenciados, voz (cobrada por minuto) e notificações por WhatsApp (cobradas por conversa).
