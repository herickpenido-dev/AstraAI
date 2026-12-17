# AstraAI — Documento de Requisitos do Produto (PRD)

> Versão 0.1 · 16/12/2026 · Proprietário: Herick Cozer Penido · Status: MVP (Fase 1) em implementação

## 1. Resumo executivo

A AstraAI é uma assistente executiva pessoal, própria e independente de fornecedor de IA. A Astra mantém **identidade, memória e regras próprias**, e usa os modelos (Claude, GPT, Gemini, locais) apenas como "motores" substituíveis. O primeiro usuário é o proprietário. A comercialização (Fase 6) é uma opção futura, não uma premissa de arquitetura.

**Tese central:** o valor não está no modelo, que vira commodity, mas na **memória estruturada e controlada pelo usuário**, no **contexto acumulado** e nas **integrações autorizadas**. Isso é o que nenhum app comercial entrega de forma portátil e sob controle do dono.

## 2. Análise crítica do documento mestre

### 2.1 Pontos fortes
- Visão clara e diferenciada: memória com tipos epistêmicos (fato × hipótese × decisão), algo raro mesmo em produtos comerciais.
- Ênfase correta em cálculos determinísticos nas finanças, com a IA apenas interpretando.
- Segurança e LGPD desde o início, não como remendo.
- Fases bem ordenadas por dependência técnica.

### 2.2 Riscos e premissas que questiono

| # | Premissa / risco | Avaliação | Recomendação |
|---|---|---|---|
| 1 | Escopo total (15 áreas, 8 especialistas, 16 integrações) | Equivale ao roadmap de uma startup com 10+ pessoas. Risco alto de dispersão e de nada ficar excelente. | Tratar como **visão de 18–24 meses**. Cada fase só começa quando a anterior estiver em uso diário real. |
| 2 | "Especialistas" como produtos separados | Oito especialistas no início multiplicam prompts, testes e manutenção. | Na Fase 2, começar com **3**: Invest, Pastoral/Theology (unificados) e Dev. Medir o uso antes de criar os demais. |
| 3 | WhatsApp Business Platform | A API oficial exige número dedicado, aprovação da Meta, templates aprovados e cobra por conversa. Não serve para ler o WhatsApp pessoal. | Usar **Telegram** (bot gratuito, API aberta) como canal de notificação. Reavaliar o WhatsApp só na Fase 6. |
| 4 | Apple Health | Não há API web: os dados só saem por app iOS nativo (HealthKit) ou exportação manual em XML. | Fase 5, junto com o app móvel. Até lá, importação manual de exames em PDF. |
| 5 | Dados da B3 | Cotações em tempo real são licenciadas e caras. Fontes gratuitas têm atraso e termos restritivos. | Fase 3 com **cotações com atraso** de fonte autorizada e preço de fechamento. Decidir sobre dados pagos só se houver necessidade real. |
| 6 | Integração IBKR | Existe a Client Portal Web API (exige gateway com sessão) e a Flex Query (relatórios, só leitura). | Começar pela **Flex Query (somente leitura)**, que tem o menor risco e o menor atrito. |
| 7 | "Memória semântica" já no MVP | Embeddings exigem um provedor extra (a Anthropic não oferece embeddings próprios) e aumentam custo e complexidade. | MVP com **busca textual em português no PostgreSQL** (custo zero). pgvector entra na Fase 2, com a escolha do provedor de embeddings. |
| 8 | Voz | Custo por minuto relevante e alta complexidade de UX. | Fase 5, como planejado. |
| 9 | Dados sensíveis (saúde, jurídico, pastoral) indo para provedores de IA | Risco de privacidade e de confidencialidade pastoral. | Sensibilidade por memória, com o nível **"restrita" nunca enviado à IA** (já implementado). Na Fase 2, avaliar Zero Data Retention com a Anthropic. |
| 10 | Notificações "proativas" | Sem infraestrutura de agendamento, qualquer promessa de monitoramento é falsa. | Fase 4 com agendador real (cron do provedor de hospedagem ou Supabase pg_cron), com registro de execução. |

### 2.3 Requisitos ausentes no documento original
1. **Backup e recuperação de desastre**, com RPO/RTO definidos (proposta: RPO 24 h, RTO 4 h).
2. **Recuperação de conta** quando o celular com o MFA for perdido (códigos de recuperação → Fase 1.1).
3. **Confidencialidade pastoral**: informações de membros (aconselhamento, disciplina) são dados de terceiros. Exigem base legal na LGPD e sensibilidade "restrita" por padrão.
4. **Política de retenção**: quanto tempo guardar conversas e registros de auditoria.
5. **Observabilidade**: logs de erro centralizados e alertas de falha (Fase 2).
6. **Ambientes separados** (desenvolvimento × produção), com dados de produção fora do ambiente de testes.
7. **Avaliação de qualidade da Astra**: um conjunto de perguntas-padrão para detectar regressão ao trocar modelo ou prompt.
8. **Proteção do sábado** como regra de sistema (implementada), estendida às automações (Fase 4).
9. **Fuso e localização**: datas, moedas e números no padrão brasileiro (implementado).
10. **Modo offline / degradação**: o que acontece quando o provedor de IA cai (alternância de modelo implementada; o modo demonstração nunca entra silenciosamente).

## 3. Objetivos e métricas de sucesso (Fase 1)

| Objetivo | Métrica | Meta |
|---|---|---|
| Uso diário real | Dias com ao menos uma conversa / semana | ≥ 5 |
| Memória útil | Memórias ativas após 30 dias | ≥ 50 |
| Custo controlado | Custo mensal de IA | ≤ limite configurado (padrão US$ 30) |
| Confiabilidade | Respostas com erro / total | < 2% |
| Segurança | Acessos sem MFA | 0 |

## 4. Requisitos funcionais — MVP (Fase 1)

| ID | Requisito | Status |
|---|---|---|
| RF-01 | Conta única do proprietário criada com token de configuração | ✅ |
| RF-02 | Login com senha + MFA (TOTP) obrigatório; bloqueio após 5 tentativas | ✅ |
| RF-03 | Chat com resposta em streaming e Markdown | ✅ |
| RF-04 | Integração com a Anthropic (Opus 5.5, Sonnet 5.5, Haiku 5.5) via API oficial | ✅ implementado · ⏳ teste com chave real pendente |
| RF-05 | Camada multimodelo com alternância automática em falha | ✅ estrutura · ⏳ outros provedores na Fase 2 |
| RF-06 | Histórico de conversas persistente, com busca e exclusão | ✅ |
| RF-07 | Memória em 5 camadas, 5 naturezas e 4 níveis de sensibilidade, com confiança, validade, fixação e controle de envio à IA | ✅ |
| RF-08 | Criar memória pelo chat (`/lembrar`, sem custo) ou salvar trecho de resposta | ✅ |
| RF-09 | Recuperação de memórias relevantes por busca textual em português | ✅ |
| RF-10 | Projetos com instruções, conversas e memórias próprias | ✅ |
| RF-11 | Configurações: perfil, forma de tratamento, modelo, profundidade, orçamento, modo sábado | ✅ |
| RF-12 | Controle de custos: registro por chamada, limites diário e mensal, painel | ✅ |
| RF-13 | Exportar e importar memórias; exportar todos os dados; excluir conta | ✅ |
| RF-14 | Interface responsiva, modo escuro, PWA instalável | ✅ (PWA básico, sem modo offline) |

## 5. Requisitos não funcionais

- **Segurança:** ver `SECURITY.md`. Chaves só no servidor; MFA obrigatório; cookies `httpOnly`; criptografia AES-256-GCM dos segredos; cabeçalhos de segurança; proteção contra CSRF e contra injeção de instruções.
- **Desempenho:** primeiro token do chat em menos de 3 s (depende do provedor); páginas em menos de 1 s.
- **Acessibilidade:** WCAG 2.1 AA; foco visível; movimento reduzido por padrão; sem branco puro; contraste confortável.
- **Custo:** infraestrutura em planos gratuitos no uso pessoal; IA dentro do orçamento definido pelo usuário.
- **Portabilidade:** PostgreSQL padrão, sem dependência de recurso proprietário. Migra entre Supabase, Neon ou servidor próprio.

## 6. Mapa de telas

```
/setup ──► /setup/mfa ──► /  (primeiro acesso)
/login ──► /login/mfa ──► /

Aplicativo (exige senha + MFA)
├── /                  Painel: saudação, alertas, indicadores, recentes, status
├── /chat              Nova conversa (opcional ?projeto=<id>)
├── /chat/[id]         Conversa
├── /conversas         Histórico com busca
├── /projetos          Lista + criação
│   └── /projetos/[id] Detalhe: instruções, conversas, memórias
├── /memoria           Central de memória: filtros, busca, criação, edição, importação/exportação
├── /consumo           Custos: hoje, mês, projeção, por dia, por modelo, últimas chamadas
├── /configuracoes     Perfil, inteligência, orçamento, sessões, LGPD
└── Módulos futuros (telas informativas, sem simulação)
    ├── /especialistas  (Fase 2)
    ├── /financas       (Fase 3)
    ├── /agenda · /automacoes · /integracoes · /notificacoes  (Fase 4)
```

## 7. Identidade visual

| Token | Cor | Uso |
|---|---|---|
| `night` | #080D19 | Fundo |
| `deep` | #101B31 | Superfícies (cartões) |
| `electric` | #437BFF | Ação principal, foco |
| `violet` | #8067FF | Identidade da Astra |
| `teal` | #34D6C5 | Sucesso, memória |
| `soft` | #EAF0FA | Texto principal (nunca branco puro) |
| `muted` / `faint` | #9AA8C2 / #6B7896 | Texto secundário / terciário |

- **Tipografia:** Manrope (geométrica, humanista, excelente legibilidade em tela escura).
- **Marca:** estrela de quatro pontas com gradiente azul → violeta → turquesa e um pequeno satélite ("astra" = estrela).
- **Princípios:** baixo brilho, poucos elementos por tela, uma ação primária por área, movimento mínimo, sem decoração gratuita.

## 8. Fora do escopo da Fase 1
Pesquisa na internet, upload de documentos, embeddings, especialistas, finanças, agenda, automações, integrações, voz e múltiplos usuários. Ver `ROADMAP.md`.
