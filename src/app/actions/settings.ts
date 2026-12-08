"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser, assertCan } from "@/lib/auth";
import { LEVEL } from "@/lib/permissions";
import { parseMoney } from "@/lib/money";
import { audit } from "@/lib/audit";
import type { ActionState } from "./transactions";

const accountSchema = z.object({
  entityId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Informe o nome da conta"),
  type: z.enum(["corrente", "poupanca", "caixa", "investimento", "cartao"]),
  initialBalance: z.string().optional(),
  cardClosingDay: z.coerce.number().int().min(1).max(31).optional(),
  cardDueDay: z.coerce.number().int().min(1).max(31).optional(),
  cardLimit: z.string().optional(),
});

export async function createAccount(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, v === "" ? undefined : String(v)]));
  const parsed = accountSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const d = parsed.data;
  try {
    assertCan(user, d.entityId, "cadastros", LEVEL.CREATE);
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  if (d.type === "cartao" && !d.cardDueDay) return { ok: false, message: "Informe o dia de vencimento do cartão." };
  await db.insert(schema.accounts).values({
    entityId: d.entityId,
    name: d.name,
    type: d.type,
    initialBalanceCents: d.type === "cartao" ? 0 : (parseMoney(d.initialBalance ?? "0") ?? 0),
    cardClosingDay: d.type === "cartao" ? (d.cardClosingDay ?? null) : null,
    cardDueDay: d.type === "cartao" ? (d.cardDueDay ?? null) : null,
    cardLimitCents: d.type === "cartao" ? parseMoney(d.cardLimit ?? "") : null,
  });
  await audit(user.id, "cadastro.conta", `cadastrou a conta "${d.name}"`, d.entityId);
  revalidatePath("/", "layout");
  return { ok: true, message: "Conta cadastrada." };
}

const categorySchema = z.object({
  entityId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Informe o nome da categoria"),
  type: z.enum(["receita", "despesa"]),
  dreGroup: z.enum(["receita", "imposto", "custo", "pessoal", "operacional", "financeiro", "investimento"]),
});

export async function createCategory(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = categorySchema.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const d = parsed.data;
  try {
    assertCan(user, d.entityId, "cadastros", LEVEL.CREATE);
    await db.insert(schema.categories).values(d);
  } catch (e) {
    const msg = (e as Error).message;
    return { ok: false, message: msg.includes("unique") || msg.includes("duplicate") ? "Esta categoria já existe." : msg };
  }
  await audit(user.id, "cadastro.categoria", `criou a categoria "${d.name}"`, d.entityId);
  revalidatePath("/", "layout");
  return { ok: true, message: "Categoria criada." };
}

export async function toggleAccount(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const [a] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, id));
  if (!a) return;
  assertCan(user, a.entityId, "cadastros", LEVEL.ADMIN);
  await db.update(schema.accounts).set({ active: !a.active }).where(eq(schema.accounts.id, id));
  await audit(user.id, "cadastro.conta", `${a.active ? "arquivou" : "reativou"} a conta "${a.name}"`, a.entityId);
  revalidatePath("/", "layout");
}

export async function toggleCategory(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const [c] = await db.select().from(schema.categories).where(eq(schema.categories.id, id));
  if (!c) return;
  assertCan(user, c.entityId, "cadastros", LEVEL.ADMIN);
  await db.update(schema.categories).set({ active: !c.active }).where(eq(schema.categories.id, id));
  await audit(user.id, "cadastro.categoria", `${c.active ? "arquivou" : "reativou"} a categoria "${c.name}"`, c.entityId);
  revalidatePath("/", "layout");
}
