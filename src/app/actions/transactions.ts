"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser, assertCan } from "@/lib/auth";
import { LEVEL, canSettle } from "@/lib/permissions";
import { parseMoney, formatBRL } from "@/lib/money";
import { todayISO, addMonths } from "@/lib/dates";
import { audit } from "@/lib/audit";

export type ActionState = { ok: boolean; message: string } | null;

const txSchema = z.object({
  id: z.coerce.number().int().optional(),
  entityId: z.coerce.number().int().positive({ message: "Escolha a operação" }),
  type: z.enum(["receita", "despesa"]),
  description: z.string().trim().min(2, "Descreva o lançamento"),
  counterparty: z.string().trim().optional(),
  amount: z.string(),
  categoryId: z.coerce.number().int().optional(),
  accountId: z.coerce.number().int().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
  paid: z.string().optional(),
  paidDate: z.string().optional(),
  repeat: z.coerce.number().int().min(1).max(60).optional(),
  notes: z.string().trim().optional(),
});

async function checkRefs(entityId: number, categoryId?: number, accountId?: number) {
  if (categoryId) {
    const [c] = await db.select().from(schema.categories).where(eq(schema.categories.id, categoryId));
    if (!c || c.entityId !== entityId) throw new Error("Categoria não pertence a esta operação.");
  }
  if (accountId) {
    const [a] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, accountId));
    if (!a || a.entityId !== entityId) throw new Error("Conta não pertence a esta operação.");
  }
}

export async function saveTransaction(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, v === "" ? undefined : String(v)]));
  const parsed = txSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const d = parsed.data;
  const amountCents = parseMoney(d.amount);
  if (!amountCents || amountCents <= 0) return { ok: false, message: "Informe um valor maior que zero." };

  try {
    assertCan(user, d.entityId, "lancamentos", LEVEL.CREATE);
    await checkRefs(d.entityId, d.categoryId, d.accountId);
    const wantsPaid = d.paid === "on";
    if (wantsPaid && !canSettle(user, d.entityId, amountCents)) {
      return { ok: false, message: "Seu limite não permite dar baixa neste valor. Salve em aberto para aprovação." };
    }
    if (wantsPaid && !d.accountId) return { ok: false, message: "Escolha a conta usada no pagamento/recebimento." };
    const paidDate = wantsPaid ? d.paidDate || todayISO() : null;

    const base = {
      entityId: d.entityId,
      type: d.type,
      description: d.description,
      counterparty: d.counterparty ?? null,
      amountCents,
      categoryId: d.categoryId ?? null,
      accountId: d.accountId ?? null,
      notes: d.notes ?? null,
      updatedAt: new Date(),
    };

    if (d.id) {
      const [existing] = await db.select().from(schema.transactions).where(eq(schema.transactions.id, d.id));
      if (!existing) return { ok: false, message: "Lançamento não encontrado." };
      // Precisa de permissão na operação de origem e na de destino.
      assertCan(user, existing.entityId, "lancamentos", LEVEL.CREATE);
      if (existing.paidDate && !canSettle(user, existing.entityId, existing.amountCents)) {
        return { ok: false, message: "Lançamento já baixado: só quem aprova este valor pode alterá-lo." };
      }
      await db
        .update(schema.transactions)
        .set({ ...base, dueDate: d.dueDate, paidDate, paidBy: paidDate ? user.id : null })
        .where(eq(schema.transactions.id, d.id));
      await audit(user.id, "lancamento.editar", `editou ${d.type} "${d.description}" (${formatBRL(amountCents)})`, d.entityId, { id: d.id });
    } else {
      const repeat = d.repeat ?? 1;
      const rows = Array.from({ length: repeat }, (_, i) => {
        const [y, m, day] = d.dueDate.split("-");
        const month = addMonths(`${y}-${m}`, i);
        const [yy, mm] = month.split("-").map(Number);
        const lastDay = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
        const due = `${month}-${String(Math.min(Number(day), lastDay)).padStart(2, "0")}`;
        return {
          ...base,
          description: repeat > 1 ? `${d.description} (${i + 1}/${repeat})` : d.description,
          dueDate: due,
          paidDate: i === 0 ? paidDate : null,
          paidBy: i === 0 && paidDate ? user.id : null,
          createdBy: user.id,
        };
      });
      await db.insert(schema.transactions).values(rows);
      await audit(
        user.id,
        "lancamento.criar",
        `lançou ${d.type} "${d.description}" de ${formatBRL(amountCents)}${repeat > 1 ? ` em ${repeat}x` : ""}`,
        d.entityId,
      );
    }
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Lançamento salvo." };
}

export async function settleTransaction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const accountId = Number(form.get("accountId")) || null;
  const paidDate = String(form.get("paidDate") || todayISO());
  const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.id, id));
  if (!tx) throw new Error("Lançamento não encontrado.");
  assertCan(user, tx.entityId, "lancamentos", LEVEL.VIEW);
  if (!canSettle(user, tx.entityId, tx.amountCents)) throw new Error("Sem permissão para dar baixa neste valor.");
  const acc = accountId ?? tx.accountId;
  if (!acc) throw new Error("Escolha a conta.");
  await checkRefs(tx.entityId, undefined, acc);
  await db
    .update(schema.transactions)
    .set({ paidDate, accountId: acc, paidBy: user.id, updatedAt: new Date() })
    .where(eq(schema.transactions.id, id));
  await audit(
    user.id,
    "lancamento.baixar",
    `deu baixa em "${tx.description}" (${formatBRL(tx.amountCents)}) como ${tx.type === "receita" ? "recebido" : "pago"}`,
    tx.entityId,
  );
  revalidatePath("/", "layout");
}

export async function reopenTransaction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.id, id));
  if (!tx) throw new Error("Lançamento não encontrado.");
  if (!canSettle(user, tx.entityId, tx.amountCents)) throw new Error("Sem permissão.");
  await db
    .update(schema.transactions)
    .set({ paidDate: null, paidBy: null, updatedAt: new Date() })
    .where(eq(schema.transactions.id, id));
  await audit(user.id, "lancamento.reabrir", `reabriu "${tx.description}" (${formatBRL(tx.amountCents)})`, tx.entityId);
  revalidatePath("/", "layout");
}

export async function deleteTransaction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.id, id));
  if (!tx) return;
  // Excluir exige nível Administrar, ou ser o autor de um lançamento ainda em aberto.
  const isAuthorOpen = tx.createdBy === user.id && !tx.paidDate;
  if (!isAuthorOpen) assertCan(user, tx.entityId, "lancamentos", LEVEL.ADMIN);
  else assertCan(user, tx.entityId, "lancamentos", LEVEL.CREATE);
  await db.delete(schema.transactions).where(and(eq(schema.transactions.id, id)));
  await audit(user.id, "lancamento.excluir", `excluiu "${tx.description}" (${formatBRL(tx.amountCents)})`, tx.entityId, tx);
  revalidatePath("/", "layout");
}
