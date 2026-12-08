import "dotenv/config";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL não configurada.");
  process.exit(1);
}
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { pgOptions } from "../src/lib/db/options";

const client = postgres(process.env.DATABASE_URL!, pgOptions(process.env.DATABASE_URL!, 1));
await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
await client.end();
console.log("Banco atualizado.");
