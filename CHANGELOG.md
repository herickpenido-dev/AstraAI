# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) · Versionamento semântico.

## [0.1.0] — 16/12/2026
### Adicionado
- Base do projeto: Next.js 16, TypeScript, Tailwind 4, Drizzle ORM, PostgreSQL 16.
- Identidade visual (paleta, tipografia Manrope, marca em estrela, modo escuro de baixo brilho).
- Configuração inicial protegida por token; login com Argon2id; MFA TOTP obrigatório; bloqueio por tentativas; auditoria.
- Chat com streaming, Markdown, copiar, salvar trecho como memória, comando `/lembrar`.
- Camada de provedores de IA com Anthropic (Opus 5.5, Sonnet 5.5, Haiku 5.5), alternância em falha, fallback de recusa no servidor, cache de prompt e modo demonstração explícito.
- Identidade da Astra (prompt de sistema) com proteção contra injeção de instruções e modo sábado.
- Central de memória: camadas, naturezas, sensibilidade, confiança, validade, fixação, controle de envio à IA, busca, importação e exportação.
- Projetos com instruções, conversas e memórias.
- Configurações: perfil, modelo, profundidade, orçamento, sessões, exportação e exclusão de conta.
- Consumo e custos: limites, gráfico diário, por modelo, projeção.
- Telas informativas dos módulos das Fases 2–4, sem simulação.
- Testes: 11 unitários (Vitest) e 20 verificações ponta a ponta (Playwright).

### Corrigido durante os testes
- Campos de formulário eram apagados após um erro (comportamento padrão do React 19).
- Busca de memórias exigia todas as palavras da pergunta; agora usa qualquer termo relevante, por relevância.
- O chat remontava após a primeira mensagem e podia perder o texto em digitação.
- O logo ficava invisível quando havia mais de uma instância na página.
