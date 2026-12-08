/** Cria as operações, as categorias padrão e o usuário proprietário. Pode rodar mais de uma vez. */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { connect } from "../src/lib/db/connect";
import { sql } from "drizzle-orm";
import * as schema from "../src/lib/db/schema";
import { DEFAULT_ENTITIES } from "../src/lib/db/defaults";

const { db, close, local } = await connect(1);
const client = { end: close };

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

// No modo local (teste no PC), sem configuração, cria um acesso padrão que exige troca de senha.
const LOCAL_DEFAULT = { email: "admin@local.test", password: "trocar123" };
const useLocalDefault = local && !process.env.SEED_OWNER_EMAIL;
const email = (useLocalDefault ? LOCAL_DEFAULT.email : (process.env.SEED_OWNER_EMAIL ?? "")).trim().toLowerCase();
const password = useLocalDefault ? LOCAL_DEFAULT.password : (process.env.SEED_OWNER_PASSWORD ?? "");
const [anyOwner] = await db.select({ id: schema.users.id }).from(schema.users).where(sql`${schema.users.isOwner}`).limit(1);
if (!email || password.length < 8) {
  if (anyOwner) {
    // Já configurado antes: nada a fazer (as variáveis podem ter sido removidas por segurança).
    await client.end();
    console.log("Proprietário já existe. Seed concluído.");
    process.exit(0);
  }
  console.error("Defina SEED_OWNER_EMAIL e SEED_OWNER_PASSWORD (mín. 8 caracteres) para criar o primeiro acesso.");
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
    mustChangePassword: useLocalDefault,
  });
  console.log(`Proprietário criado: ${email}`);
  if (useLocalDefault) console.log(`Primeiro acesso: e-mail ${email} · senha ${password} (o sistema pede para trocar).`);
} else {
  console.log("Proprietário já existe.");
}
await client.end();
console.log("Seed concluído.");
