/** Cria as operações, as categorias padrão e o usuário proprietário. Pode rodar mais de uma vez. */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import * as schema from "../src/lib/db/schema";
import { DEFAULT_ENTITIES } from "../src/lib/db/defaults";

const client = postgres(process.env.DATABASE_URL!, { max: 1, prepare: false });
const db = drizzle(client, { schema });

for (const [i, e] of DEFAULT_ENTITIES.entries()) {
  const [row] = await db
    .insert(schema.entities)
    .values({ slug: e.slug, name: e.name, kind: e.kind, color: e.color, description: e.description, sortOrder: i })
    .onConflictDoUpdate({ target: schema.entities.slug, set: { sortOrder: i } })
    .returning();
  await db
    .insert(schema.categories)
    .values(e.categories.map(([name, type, dreGroup]) => ({ entityId: row.id, name, type, dreGroup })))
    .onConflictDoNothing();
}

const email = (process.env.SEED_OWNER_EMAIL ?? "").trim().toLowerCase();
const password = process.env.SEED_OWNER_PASSWORD ?? "";
if (!email || password.length < 8) {
  console.error("Defina SEED_OWNER_EMAIL e SEED_OWNER_PASSWORD (mín. 8 caracteres) no .env");
  process.exit(1);
}
const existing = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email}`);
if (!existing.length) {
  await db.insert(schema.users).values({
    name: process.env.SEED_OWNER_NAME || "Proprietário",
    email,
    passwordHash: await bcrypt.hash(password, 11),
    isOwner: true,
    jobTitle: "Proprietário",
  });
  console.log(`Proprietário criado: ${email}`);
} else {
  console.log("Proprietário já existe.");
}
await client.end();
console.log("Seed concluído.");
