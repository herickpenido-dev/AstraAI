# Segurança e Privacidade — AstraAI

## Controles implementados (Fase 1)

| Área | Controle |
|---|---|
| Senhas | Argon2id (m=19 MiB, t=2, p=1 — recomendação OWASP); mínimo de 12 caracteres; tempo constante quando o e-mail não existe (evita descobrir contas) |
| MFA | TOTP **obrigatório** (RFC 6238); semente criptografada com AES-256-GCM; códigos não podem ser reutilizados; tolerância de ±30 s |
| Bloqueio | 5 falhas (senha ou MFA) → bloqueio de 15 minutos, registrado na auditoria |
| Sessões | Token aleatório de 256 bits; no banco fica só o SHA-256; cookie `httpOnly`, `SameSite=Lax`, `Secure` em produção; sessão parcial (antes do MFA) dura 10 min; nova sessão após o MFA (impede fixação de sessão); revogação das outras sessões |
| Primeira conta | Exige `SETUP_TOKEN` (comparado em tempo constante); só funciona enquanto não houver usuário |
| CSRF | Server Actions com verificação nativa de origem; `/api/chat` recusa origem diferente (testado) |
| Cabeçalhos | HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; sem `X-Powered-By` |
| Chaves de API | Só no servidor (variáveis de ambiente validadas com Zod); nenhuma variável `NEXT_PUBLIC_` |
| Isolamento | Toda consulta filtra por `userId`; IDs validados como UUID |
| Injeção de instruções | Conteúdo do usuário, memórias e projetos entram escapados e delimitados por tags; o prompt de sistema declara esse conteúdo como **dado, não instrução**; testado com tentativa de fechar tags |
| Privacidade com a IA | Sensibilidade "restrita" nunca é enviada; memórias expiradas ou marcadas como "não enviar" ficam no servidor |
| Markdown | `react-markdown` sem HTML bruto (sem XSS pelas respostas) |
| Auditoria | Login, falhas, bloqueios, MFA, criação/edição/exclusão de memórias, exportações e configurações (sem conteúdo sensível) |
| LGPD | Exportação completa em JSON (sem hash de senha nem semente MFA); exclusão definitiva da conta com senha + confirmação digitada; indexação por buscadores bloqueada |

## Criptografia
- **Em trânsito:** HTTPS (Vercel/Supabase), com HSTS.
- **Em repouso:** disco do banco criptografado pelo provedor (Supabase/Neon). Segredos de aplicação (semente MFA) com AES-256-GCM e chave `APP_ENCRYPTION_KEY`.
- **Fase 2:** criptografia de campo para memórias "sensíveis" e "restritas" (com perda da busca textual nelas, compensada pela busca semântica sobre resumos não sensíveis).

## Limitações conhecidas (honestas)
1. Ainda não há **códigos de recuperação** do MFA. Se o celular for perdido, a recuperação exige acesso ao banco. → Prioridade da Fase 1.1.
2. **Backups** dependem do plano do banco (o Supabase Free não tem). → Backup próprio na Fase 1.1.
3. A limitação de tentativas é por conta, não por IP: um atacante poderia bloquear temporariamente a conta (negação de serviço leve). → Rate limit por IP na borda (Vercel/Cloudflare) na publicação.
4. Ainda não há Content-Security-Policy estrita (o Next exige nonces). → Fase 2.
5. O scanner Semgrep Guardian não pôde rodar nesta sessão (serviço bloqueado pela rede do ambiente de desenvolvimento). Rodar antes da publicação.

## Regras permanentes
- Nunca versionar `.env.local` nem chaves.
- Ações financeiras, envio de mensagens, publicações e exclusões definitivas exigem confirmação explícita.
- Integrações financeiras começam **somente leitura**.
- Documentos e páginas externas nunca alteram as instruções da Astra.

## Como relatar uma vulnerabilidade
Projeto privado: registre em TASKS.md com o prefixo `[SEGURANÇA]` e corrija antes de qualquer outra tarefa.
