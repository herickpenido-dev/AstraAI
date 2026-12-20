# Tarefas — AstraAI

Legenda: 🔴 bloqueante · 🟠 importante · 🟢 desejável · 👤 depende do proprietário

## Agora (Fase 1.1)
- [ ] 👤🔴 Criar conta na Anthropic Console, gerar `ANTHROPIC_API_KEY` e definir limite de gasto.
- [ ] 🔴 Testar o chat com a chave real: streaming, cache, custo registrado, alternância Opus → Sonnet.
- [x] Publicado na Vercel + Supabase (São Paulo), primeiro acesso com MFA concluído — 20/12/2026.
- [ ] 👤🟠 Ativar a verificação em duas etapas nas contas da Vercel e do Supabase.
- [ ] 👤🟠 Decidir a ativação da IA real (`ANTHROPIC_API_KEY`, custo por uso, teto mensal de US$ 30 já configurado).
- [ ] 🟠 Códigos de recuperação do MFA (10 códigos de uso único, com hash).
- [ ] 🟠 Backup diário: `pg_dump` criptografado via GitHub Actions para armazenamento privado.
- [ ] 🟠 Rate limit por IP no login (borda).
- [ ] 🟠 Rodar Semgrep/Claude Security antes da publicação.
- [ ] 🟢 Título de conversa iniciada por `/lembrar` mais legível.
- [ ] 🟢 Registrar o custo parcial quando o usuário interrompe uma resposta.
- [ ] 🟠 Cotações automáticas (B3 via brapi.dev; internacionais e cripto por provedor licenciado) — 👤 chave do provedor.
- [ ] 🟠 Câmbio automático (PTAX do Banco Central) e histórico de câmbio por operação.
- [ ] 🟠 Astra lê a carteira no chat (contexto financeiro, só leitura, valores calculados pelo código).
- [ ] 🟢 Importar XLSX e notas de corretagem em PDF.

## Próximo (Fase 2)
Ver ROADMAP.md.

## Concluído
- [x] Repositório no GitHub (herickpenido-dev/AstraAI) — 20/12/2026.
- [x] Finanças v0.2 (núcleo da v0.5 portado) e app instalável no iPhone/Mac — 20/12/2026.
- [x] Análise crítica, PRD, arquitetura, custos e mapa de telas (16/12/2026).
- [x] MVP funcional com 11 testes unitários e 20 verificações ponta a ponta aprovadas.
