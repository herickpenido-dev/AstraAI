# Publicar a AstraAI (Supabase + Vercel)

Tempo estimado: **20–30 minutos**, uma única vez. Custo: **R$ 0** (planos gratuitos).
Depois disso, cada atualização enviada ao GitHub é publicada sozinha.

> Use um computador (o Mac é ideal). Três valores serão gerados no caminho —
> guarde-os num gerenciador de senhas (ex.: Senhas do iCloud) e **não os envie por chat**.

---

## Parte 1 — Banco de dados (Supabase)

1. Acesse **supabase.com** → *Start your project* → entre com a conta do GitHub.
2. *New project*:
   - **Name:** `astraai`
   - **Database password:** clique em *Generate a password* e **copie** (valor ①).
   - **Region:** *South America (São Paulo)*.
   - Plano **Free** → *Create new project*. Aguarde ~2 minutos.
3. No topo do projeto, clique em **Connect**.
4. Escolha **Transaction pooler** e copie a URI. Ela tem este formato:
   `postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-sa-east-1.pooler.supabase.com:6543/postgres`
5. Substitua `[YOUR-PASSWORD]` pela senha ① (sem os colchetes). Esse é o **DATABASE_URL** (valor ②).
   - Se a senha tiver caracteres como `@ # / ?`, gere outra só com letras e números.

## Parte 2 — Chaves do app (no Mac)

Abra o **Terminal** (⌘ + Espaço → “Terminal”) e rode, uma linha por vez:

```bash
openssl rand -hex 32
openssl rand -base64 24
```

- A 1ª linha gerada é o **APP_ENCRYPTION_KEY** (64 caracteres).
- A 2ª é o **SETUP_TOKEN** (valor ③) — será pedido uma única vez, ao criar sua conta.

## Parte 3 — Hospedagem (Vercel)

1. Acesse **vercel.com** → *Sign Up* → plano **Hobby** → *Continue with GitHub*.
2. *Add New… → Project* → importe o repositório **AstraAI**.
   (Se não aparecer: *Adjust GitHub App Permissions* e libere o repositório.)
3. Antes de clicar em *Deploy*, abra **Environment Variables** e cadastre:

| Nome | Valor |
|---|---|
| `DATABASE_URL` | valor ② |
| `APP_ENCRYPTION_KEY` | 1ª linha do Terminal |
| `SETUP_TOKEN` | valor ③ |
| `ALLOW_DEMO_PROVIDER` | `true` (até cadastrar a chave da Anthropic) |
| `ANTHROPIC_API_KEY` | deixe sem cadastrar por enquanto |

4. Clique em **Deploy**. O próprio deploy cria as tabelas no Supabase e as protege
   (você verá `✓ Banco atualizado e protegido.` no log). Leva ~2 minutos.
5. Ao terminar, a Vercel mostra o endereço, algo como `https://astraai-xxxx.vercel.app`.

## Parte 4 — Primeiro acesso

1. Abra o endereço → você cai em **Configuração inicial**.
2. Informe e-mail, uma senha forte (12+ caracteres) e o **SETUP_TOKEN** ③.
3. Escaneie o QR code com o app de autenticação (Senhas do iPhone, Google Authenticator ou 1Password)
   e digite o código de 6 dígitos.
4. Pronto. A página de configuração inicial **se desativa sozinha** depois da primeira conta.

## Parte 5 — Instalar como aplicativo

- **iPhone/iPad:** Safari → endereço do app → botão **Compartilhar** → **Adicionar à Tela de Início**.
- **Mac (Sonoma ou superior):** Safari → endereço do app → menu **Arquivo** → **Adicionar ao Dock**.

---

## Depois

- **IA real:** quando tiver a chave da Anthropic, em Vercel → *Settings → Environment Variables*
  cadastre `ANTHROPIC_API_KEY`, mude `ALLOW_DEMO_PROVIDER` para `false` e clique em *Redeploy*.
- **Atenção ao plano gratuito do Supabase:** o projeto é **pausado após 7 dias sem uso**
  (reativa com um clique no painel) e **não tem backup automático**. Com uso diário não pausa.
  Para backup diário, o plano Pro custa US$ 25/mês — decisão sua.
- **Vercel Hobby** é para uso pessoal e não comercial. Se a AstraAI virar produto, migrar para o plano Pro.

## Se algo der errado

| Sintoma | Causa provável |
|---|---|
| Deploy falha com “DATABASE_URL não definida” | Variável não cadastrada antes do deploy → cadastre e clique em *Redeploy*. |
| Deploy falha com “password authentication failed” | Senha errada no DATABASE_URL, ou `[YOUR-PASSWORD]` ainda com colchetes. |
| Deploy falha com “ENOTFOUND” ou tempo esgotado | Usou a conexão *Direct* em vez de *Transaction pooler*. |
| Página mostra erro ao abrir | Confira `APP_ENCRYPTION_KEY` (64 caracteres, só 0-9 e a-f). |
| “Token de configuração inválido” | O SETUP_TOKEN digitado difere do cadastrado na Vercel. |
