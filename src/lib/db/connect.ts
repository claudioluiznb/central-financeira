/**
 * Abre a conexão com o banco.
 * - Com DATABASE_URL: PostgreSQL de verdade (Supabase, Neon, servidor próprio...).
 * - Sem DATABASE_URL: modo LOCAL, com um PostgreSQL embutido (PGlite) que grava os
 *   dados na pasta `dados-locais/`. Não precisa instalar banco nenhum: ideal para testar no PC.
 */
import path from "node:path";
import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { pgOptions } from "./options";

export type Db = PostgresJsDatabase<typeof schema>;

export const LOCAL_DATA_DIR = path.join(process.cwd(), "dados-locais");

export function isLocalMode() {
  return !process.env.DATABASE_URL;
}

export async function connect(max = 10): Promise<{ db: Db; close: () => Promise<void>; local: boolean }> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const client = postgres(url, pgOptions(url, max));
    return { db: drizzlePg(client, { schema }), close: () => client.end(), local: false };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle: drizzleLite } = await import("drizzle-orm/pglite");
  const client = await PGlite.create(LOCAL_DATA_DIR);
  // A API do Drizzle é a mesma nos dois drivers.
  const db = drizzleLite(client, { schema }) as unknown as Db;
  return { db, close: () => client.close(), local: true };
}

export async function runMigrations(db: Db, local: boolean) {
  if (local) {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db as never, { migrationsFolder: "./drizzle" });
  } else {
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    await migrate(db, { migrationsFolder: "./drizzle" });
  }
}
