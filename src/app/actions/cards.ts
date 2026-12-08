"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { and, eq, isNull, sql, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser, assertCan } from "@/lib/auth";
import { LEVEL, canSettle } from "@/lib/permissions";
import { merchantKey } from "@/lib/import/classify";
import { formatBRL } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { audit } from "@/lib/audit";

const itemSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().min(1).max(300),
  amountCents: z.number().int(),
  installment: z.string().nullable(),
  entityId: z.number().int().nullable(),
  categoryId: z.number().int().nullable(),
  include: z.boolean(),
  kind: z.enum(["compra", "credito", "pagamento"]),
});

const importSchema = z.object({
  accountId: z.number().int(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  referenceMonth: z.string().regex(/^\d{4}-\d{2}$/),
  fileName: z.string().max(200).nullable(),
  items: z.array(itemSchema).min(1).max(2000),
});

export type ImportPayload = z.infer<typeof importSchema>;

const GENERIC_KEYS = new Set(["PAGAMENTO", "PAGAMENTO RECEBIDO", "IOF", "ESTORNO", "COMPRA", "DEBITO"]);

export async function confirmImport(payload: ImportPayload): Promise<{ ok: boolean; message: string; statementId?: number }> {
  const user = await requireUser();
  const parsed = importSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, message: "Dados da importação inválidos." };
  const d = parsed.data;

  const [card] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, d.accountId));
  if (!card || card.type !== "cartao") return { ok: false, message: "Cartão não encontrado." };

  const items = d.items.filter((i) => i.include && i.kind !== "pagamento");
  if (!items.length) return { ok: false, message: "Nenhum item selecionado para importar." };
  if (items.some((i) => !i.entityId)) return { ok: false, message: "Defina a operação de todos os itens marcados." };

  const entityIds = [...new Set(items.map((i) => i.entityId!))];
  const cats = await db.select().from(schema.categories).where(inArray(schema.categories.entityId, entityIds));
  try {
    assertCan(user, card.entityId, "cartoes", LEVEL.CREATE);
    for (const id of entityIds) assertCan(user, id, "lancamentos", LEVEL.CREATE);
    for (const i of items) {
      if (i.categoryId && !cats.some((c) => c.id === i.categoryId && c.entityId === i.entityId)) {
        throw new Error(`Categoria inválida para "${i.description}".`);
      }
    }
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }

  const dup = await db
    .select()
    .from(schema.cardStatements)
    .where(and(eq(schema.cardStatements.accountId, card.id), eq(schema.cardStatements.referenceMonth, d.referenceMonth)));
  if (dup.length) {
    return { ok: false, message: "A fatura deste mês já foi importada para este cartão. Exclua a anterior para importar de novo." };
  }

  const total = items.reduce((s, i) => s + i.amountCents, 0);
  const statementId = await db.transaction(async (tx) => {
    const [st] = await tx
      .insert(schema.cardStatements)
      .values({
        accountId: card.id,
        referenceMonth: d.referenceMonth,
        dueDate: d.dueDate,
        totalCents: total,
        fileName: d.fileName,
        itemCount: items.length,
        importedBy: user.id,
      })
      .returning();
    await tx.insert(schema.transactions).values(
      items.map((i) => {
        const own = i.entityId === card.entityId;
        return {
          entityId: i.entityId!,
          type: "despesa",
          description: i.description,
          amountCents: i.amountCents, // estornos ficam negativos e reduzem a despesa da categoria
          categoryId: i.categoryId,
          accountId: own ? card.id : null,
          dueDate: d.dueDate,
          purchaseDate: i.date,
          installment: i.installment,
          cardStatementId: st.id,
          isReimbursement: !own,
          notes: own ? null : `Pago no cartão ${card.name}: reembolsar o titular.`,
          createdBy: user.id,
        };
      }),
    );
    // Aprende: estabelecimento → operação/categoria.
    for (const i of items) {
      const key = merchantKey(i.description);
      if (key.length < 3 || GENERIC_KEYS.has(key)) continue;
      await tx
        .insert(schema.importRules)
        .values({ pattern: key, entityId: i.entityId!, categoryId: i.categoryId, hits: 1, createdBy: user.id })
        .onConflictDoUpdate({
          target: schema.importRules.pattern,
          set: { entityId: i.entityId!, categoryId: i.categoryId, hits: sql`${schema.importRules.hits} + 1` },
        });
    }
    return st.id;
  });

  const reimb = items.filter((i) => i.entityId !== card.entityId);
  await audit(
    user.id,
    "fatura.importar",
    `importou fatura ${d.referenceMonth} do cartão ${card.name}: ${items.length} itens, ${formatBRL(total)}` +
      (reimb.length ? ` (${reimb.length} de outras operações)` : ""),
    card.entityId,
    { statementId },
  );
  revalidatePath("/", "layout");
  return { ok: true, message: "Fatura importada.", statementId };
}

export async function payStatement(form: FormData) {
  const user = await requireUser();
  const statementId = Number(form.get("statementId"));
  const accountId = Number(form.get("accountId"));
  const paidDate = String(form.get("paidDate") || todayISO());
  const [st] = await db.select().from(schema.cardStatements).where(eq(schema.cardStatements.id, statementId));
  if (!st) throw new Error("Fatura não encontrada.");
  const [card] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, st.accountId));
  const [bank] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, accountId));
  if (!bank || bank.entityId !== card.entityId || bank.type === "cartao") throw new Error("Conta de pagamento inválida.");
  const open = await db
    .select()
    .from(schema.transactions)
    .where(
      and(
        eq(schema.transactions.cardStatementId, st.id),
        eq(schema.transactions.entityId, card.entityId),
        isNull(schema.transactions.paidDate),
      ),
    );
  const total = open.reduce((s, x) => s + x.amountCents, 0);
  if (!canSettle(user, card.entityId, total)) throw new Error("Sem permissão para pagar este valor.");
  await db
    .update(schema.transactions)
    .set({ paidDate, accountId: bank.id, paidBy: user.id, updatedAt: new Date() })
    .where(
      and(
        eq(schema.transactions.cardStatementId, st.id),
        eq(schema.transactions.entityId, card.entityId),
        isNull(schema.transactions.paidDate),
      ),
    );
  await audit(user.id, "fatura.pagar", `pagou a fatura ${st.referenceMonth} do cartão ${card.name} (${formatBRL(total)})`, card.entityId);
  revalidatePath("/", "layout");
}

export async function deleteStatement(form: FormData) {
  const user = await requireUser();
  const statementId = Number(form.get("statementId"));
  const [st] = await db.select().from(schema.cardStatements).where(eq(schema.cardStatements.id, statementId));
  if (!st) return;
  const [card] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, st.accountId));
  assertCan(user, card.entityId, "cartoes", LEVEL.ADMIN);
  const txEntities = await db
    .selectDistinct({ entityId: schema.transactions.entityId })
    .from(schema.transactions)
    .where(eq(schema.transactions.cardStatementId, st.id));
  for (const e of txEntities) assertCan(user, e.entityId, "lancamentos", LEVEL.ADMIN);
  await db.delete(schema.cardStatements).where(eq(schema.cardStatements.id, st.id));
  await audit(user.id, "fatura.excluir", `excluiu a fatura ${st.referenceMonth} do cartão ${card.name}`, card.entityId);
  revalidatePath("/", "layout");
}
