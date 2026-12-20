// Aplica as migrações do banco e trava as tabelas contra acesso externo.
// Roda sozinho a cada publicação na Vercel (script "vercel-build") e pode ser
// executado manualmente: DATABASE_URL=... node scripts/migrate.mjs
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

function fail(msg, hints = []) {
  console.error(`✗ ${msg}`);
  for (const h of hints) console.error(`  → ${h}`);
  process.exit(1);
}

const raw = process.env.DATABASE_URL;
if (!raw) {
  fail("DATABASE_URL não definida.", [
    "Vercel → Settings → Environment Variables: crie DATABASE_URL marcando Production, Preview e Development.",
    "Depois: Deployments → ⋯ → Redeploy.",
  ]);
}

const url = raw.trim().replace(/^["']|["']$/g, "");
let parsed;
try {
  parsed = new URL(url);
} catch {
  fail("DATABASE_URL não é um endereço válido.", [
    "Cole exatamente o texto copiado do Supabase, começando por postgresql://",
    "Se a senha tiver @ # / ? : ou %, troque a senha do banco por uma só com letras e números.",
  ]);
}

// Resumo sem senha, para conferir no log.
const resumo = `${parsed.protocol}//${decodeURIComponent(parsed.username)}:•••@${parsed.hostname}:${parsed.port || "5432"}${parsed.pathname}`;
console.log(`Banco: ${resumo}`);

const hints = [];
if (/YOUR-PASSWORD|\[|\]/i.test(url)) hints.push("A senha ainda está como [YOUR-PASSWORD] (ou com colchetes): substitua pela senha real, sem [ ].");
if (/^db\..+\.supabase\.co$/.test(parsed.hostname)) hints.push("Este é o endereço direto (db.xxx.supabase.co), que a Vercel não alcança. Use o Transaction pooler (…pooler.supabase.com:6543).");
if (parsed.hostname.endsWith("pooler.supabase.com") && parsed.port !== "6543") hints.push("No pooler do Supabase use a porta 6543 (Transaction pooler).");
if (parsed.hostname.endsWith("pooler.supabase.com") && !decodeURIComponent(parsed.username).includes(".")) hints.push("O usuário do pooler deve ser postgres.<id-do-projeto>, não só postgres.");
if (hints.length) fail("A DATABASE_URL parece incorreta.", hints);

// prepare:false — compatível com o pooler do Supabase em modo transação (porta 6543).
const sql = postgres(url, { max: 1, prepare: false, connect_timeout: 15, onnotice: () => {} });
try {
  await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });

  // Defesa em profundidade para o Supabase: a "Data API" (PostgREST) expõe o
  // schema public a quem tiver a chave anônima. Com RLS ligado e sem políticas,
  // ela não lê nem grava nada. O app conecta como dono das tabelas e não é afetado.
  await sql.unsafe(`
    DO $$
    DECLARE t record;
    BEGIN
      FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
      END LOOP;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated';
        EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated';
      END IF;
    END $$;
  `);
  console.log("✓ Banco atualizado e protegido.");
} catch (err) {
  const e = err?.cause ?? err; // o Drizzle embrulha o erro do Postgres em `cause`
  const code = e.code ?? "";
  const msg = String(e.message ?? e);
  const dica =
    code === "28P01" || /password authentication failed/i.test(msg)
      ? "Senha recusada: confira a senha do banco (Supabase → Project Settings → Database → Reset database password)."
      : code === "ENOTFOUND"
        ? "Endereço do servidor não encontrado: copie de novo a URI do Transaction pooler."
        : code === "ENETUNREACH" || code === "ETIMEDOUT" || code === "CONNECT_TIMEOUT"
          ? "Sem rota até o banco: use o Transaction pooler (porta 6543), não a conexão direta."
          : /tenant or user not found/i.test(msg)
            ? "Usuário do pooler incorreto: deve ser postgres.<id-do-projeto>, exatamente como o Supabase mostra."
            : null;
  console.error(`✗ Falha na migração${code ? ` (${code})` : ""}: ${msg}`);
  if (dica) console.error(`  → ${dica}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
