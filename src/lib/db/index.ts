import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { env } from "../env";

type Db = PostgresJsDatabase<typeof schema>;
const globalForDb = globalThis as unknown as { astraDb?: Db };

/**
 * Conexão criada só no primeiro uso. Assim o build de produção (que importa os
 * módulos para analisar as rotas) não exige as variáveis de ambiente secretas.
 */
function getDb(): Db {
  if (globalForDb.astraDb) return globalForDb.astraDb;
  const sql = postgres(env().DATABASE_URL, { max: 5, prepare: false });
  const instance = drizzle(sql, { schema });
  globalForDb.astraDb = instance; // reaproveita o pool entre recargas e invocações
  return instance;
}

export const db = new Proxy({} as Db, {
  get(_, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export { schema };
