# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) · Versionamento semântico.

## [0.2.1] — 20/12/2026
### Adicionado
- Pronto para publicação: migração versionada (`drizzle/0000_inicial.sql`), script `scripts/migrate.mjs` executado a cada deploy (`vercel-build`), região São Paulo (`vercel.json`) e guia passo a passo em `docs/DEPLOY.md`.

### Corrigido
- Migração com diagnóstico em português (senha, porta, endereço, usuário do pooler), sem exibir a senha.
- O build da Vercel falhava ao exigir `APP_ENCRYPTION_KEY` e `SETUP_TOKEN` durante a compilação: a conexão com o banco agora é aberta só na primeira consulta.

### Segurança
- Toda tabela recebe RLS sem políticas e perde as permissões dos papéis `anon`/`authenticated`: a API pública do Supabase não acessa os dados. Verificado com as 24 verificações ponta a ponta sobre um banco migrado.

## [0.2.0] — 20/12/2026
### Adicionado
- **Finanças** (código da v0.5 portado para TypeScript e integrado à AstraAI): carteira B3, internacional e cripto; operações; custo médio; resultado realizado e não realizado; caixa por moeda; proventos; câmbio manual; cotação manual por ativo com data; distribuição por mercado.
- Importação CSV/TSV em duas etapas (conferência linha a linha → confirmação atômica), com detecção de duplicatas, modos “Adicionar” e “Reconstruir”, modelos para download e posições iniciais sem histórico.
- Metas de alocação, distribuição do próximo aporte e simulador de juros compostos (cálculo no próprio aparelho).
- Modo privacidade (oculta valores), exportação das operações em CSV e inclusão da carteira na exportação LGPD.
- **App instalável no iPhone, iPad e Mac** (PWA): ícones PNG, metadados Apple, área segura (entalhe e barra inicial), atalhos, página “sem conexão”. O service worker não guarda dados pessoais em cache.
- Testes: 28 unitários e 24 verificações ponta a ponta.

### Alterado
- Item de menu “Radar financeiro (F3)” substituído por “Finanças”, ativo.

### Segurança
- As posições reais que estavam fixas no código da v0.5 **não** foram trazidas: a carteira fica só no banco, ligada ao login.
- Controle de concorrência (`rev`) impede que duas janelas sobrescrevam a carteira uma da outra.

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
