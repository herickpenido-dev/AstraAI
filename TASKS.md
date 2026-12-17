# Tarefas — AstraAI

Legenda: 🔴 bloqueante · 🟠 importante · 🟢 desejável · 👤 depende do proprietário

## Agora (Fase 1.1)
- [ ] 👤🔴 Criar repositório privado no GitHub para o código (o ambiente de desenvolvimento é temporário).
- [ ] 👤🔴 Criar conta na Anthropic Console, gerar `ANTHROPIC_API_KEY` e definir limite de gasto.
- [ ] 🔴 Testar o chat com a chave real: streaming, cache, custo registrado, alternância Opus → Sonnet.
- [ ] 👤🟠 Criar projeto no Supabase (região São Paulo) e na Vercel.
- [ ] 🟠 Gerar migrações versionadas (`pnpm db:generate`) antes do primeiro deploy.
- [ ] 🟠 Códigos de recuperação do MFA (10 códigos de uso único, com hash).
- [ ] 🟠 Backup diário: `pg_dump` criptografado via GitHub Actions para armazenamento privado.
- [ ] 🟠 Rate limit por IP no login (borda).
- [ ] 🟠 Rodar Semgrep/Claude Security antes da publicação.
- [ ] 🟢 Título de conversa iniciada por `/lembrar` mais legível.
- [ ] 🟢 Registrar o custo parcial quando o usuário interrompe uma resposta.
- [ ] 🟢 Ícones PNG para o PWA no iOS (`apple-touch-icon`).

## Próximo (Fase 2)
Ver ROADMAP.md.

## Concluído
- [x] Análise crítica, PRD, arquitetura, custos e mapa de telas (16/12/2026).
- [x] MVP funcional com 11 testes unitários e 20 verificações ponta a ponta aprovadas.
