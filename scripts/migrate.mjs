// Aplica as migrações do banco e trava as tabelas contra acesso externo.
// Roda sozinho a cada publicação na Vercel (script "vercel-build") e pode ser
// executado manualmente: DATABASE_URL=... node scripts/migrate.mjs
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL não definida — configure-a nas variáveis de ambiente da Vercel.");
  process.exit(1);
}

// prepare:false — compatível com o pooler do Supabase em modo transação (porta 6543).
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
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
} catch (e) {
  console.error("✗ Falha na migração:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
