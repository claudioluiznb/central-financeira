import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, isNotNull, lte, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "./db";
import { monthRange } from "./dates";

const t = schema.transactions;

/** Aportes em investimento não entram no resultado (são movimentação de patrimônio). */
const notInvestment = sql`coalesce(${schema.categories.dreGroup}, '') <> 'investimento'`;

export async function entitySummaries(entityIds: number[], month: string) {
  if (!entityIds.length) return [];
  const { start, end } = monthRange(month);
  const rows = await db
    .select({
      entityId: t.entityId,
      receita: sql<number>`coalesce(sum(case when ${t.type}='receita' then ${t.amountCents} end),0)::bigint`.mapWith(Number),
      despesa: sql<number>`coalesce(sum(case when ${t.type}='despesa' then ${t.amountCents} end),0)::bigint`.mapWith(Number),
    })
    .from(t)
    .leftJoin(schema.categories, eq(schema.categories.id, t.categoryId))
    .where(and(inArray(t.entityId, entityIds), gte(t.dueDate, start), lte(t.dueDate, end), notInvestment))
    .groupBy(t.entityId);
  return entityIds.map((id) => {
    const r = rows.find((x) => x.entityId === id);
    const receita = r?.receita ?? 0;
    const despesa = r?.despesa ?? 0;
    return { entityId: id, receita, despesa, resultado: receita - despesa };
  });
}

/** Resultado mensal (competência) por operação para os meses pedidos. */
export async function monthlyResults(entityIds: number[], months: string[]) {
  if (!entityIds.length || !months.length) return [];
  const start = monthRange(months[0]).start;
  const end = monthRange(months[months.length - 1]).end;
  const rows = await db
    .select({
      entityId: t.entityId,
      month: sql<string>`to_char(${t.dueDate}, 'YYYY-MM')`,
      resultado: sql<number>`coalesce(sum(case when ${t.type}='receita' then ${t.amountCents} else -${t.amountCents} end),0)::bigint`.mapWith(Number),
    })
    .from(t)
    .leftJoin(schema.categories, eq(schema.categories.id, t.categoryId))
    .where(and(inArray(t.entityId, entityIds), gte(t.dueDate, start), lte(t.dueDate, end), notInvestment))
    .groupBy(t.entityId, sql`to_char(${t.dueDate}, 'YYYY-MM')`);
  return rows;
}

/** Saldo de cada conta (exceto cartões): saldo inicial + recebido − pago. */
export async function accountBalances(entityIds: number[]) {
  if (!entityIds.length) return [];
  const rows = await db
    .select({
      account: schema.accounts,
      movement: sql<number>`coalesce(sum(case when ${t.paidDate} is not null then (case when ${t.type}='receita' then ${t.amountCents} else -${t.amountCents} end) end),0)::bigint`.mapWith(Number),
    })
    .from(schema.accounts)
    .leftJoin(t, eq(t.accountId, schema.accounts.id))
    .where(and(inArray(schema.accounts.entityId, entityIds), eq(schema.accounts.active, true)))
    .groupBy(schema.accounts.id)
    .orderBy(asc(schema.accounts.entityId), asc(schema.accounts.name));
  return rows.map((r) => ({
    ...r.account,
    balanceCents: r.account.type === "cartao" ? 0 : r.account.initialBalanceCents + r.movement,
  }));
}

/** Itens de fatura da própria operação são pagos juntos: ficam fora das listas avulsas. */
export const notStatementItem = sql`(${t.cardStatementId} is null or ${t.isReimbursement})`;

/** Faturas de cartão com itens em aberto (valor ainda não pago). */
export async function openStatements(entityIds: number[], untilISO?: string) {
  if (!entityIds.length) return [];
  const rows = await db
    .select({
      statement: schema.cardStatements,
      card: schema.accounts,
      entity: schema.entities,
      openCents: sql<number>`sum(${t.amountCents})::bigint`.mapWith(Number),
    })
    .from(t)
    .innerJoin(schema.cardStatements, eq(schema.cardStatements.id, t.cardStatementId))
    .innerJoin(schema.accounts, eq(schema.accounts.id, schema.cardStatements.accountId))
    .innerJoin(schema.entities, eq(schema.entities.id, schema.accounts.entityId))
    .where(
      and(
        inArray(schema.accounts.entityId, entityIds),
        eq(t.entityId, schema.accounts.entityId),
        isNull(t.paidDate),
        untilISO ? lte(schema.cardStatements.dueDate, untilISO) : undefined,
      ),
    )
    .groupBy(schema.cardStatements.id, schema.accounts.id, schema.entities.id)
    .orderBy(asc(schema.cardStatements.dueDate));
  return rows;
}

export type DueItem = {
  key: string;
  href: string;
  dueDate: string;
  description: string;
  type: string;
  amountCents: number;
  entity: typeof schema.entities.$inferSelect;
};

export async function upcoming(entityIds: number[], untilISO: string, limit = 8): Promise<DueItem[]> {
  if (!entityIds.length) return [];
  const [txs, statements] = await Promise.all([
    db
      .select({ tx: t, entity: schema.entities })
      .from(t)
      .innerJoin(schema.entities, eq(schema.entities.id, t.entityId))
      .where(and(inArray(t.entityId, entityIds), isNull(t.paidDate), lte(t.dueDate, untilISO), notStatementItem))
      .orderBy(asc(t.dueDate), desc(t.amountCents))
      .limit(limit),
    openStatements(entityIds, untilISO),
  ]);
  const items: DueItem[] = [
    ...txs.map(({ tx, entity }) => ({
      key: `t${tx.id}`,
      href: `/lancamentos/${tx.id}`,
      dueDate: tx.dueDate,
      description: tx.description,
      type: tx.type,
      amountCents: tx.amountCents,
      entity,
    })),
    ...statements.map((s) => ({
      key: `s${s.statement.id}`,
      href: `/cartoes/fatura/${s.statement.id}`,
      dueDate: s.statement.dueDate,
      description: `Fatura ${s.card.name}`,
      type: "despesa",
      amountCents: s.openCents,
      entity: s.entity,
    })),
  ];
  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.amountCents - a.amountCents).slice(0, limit);
}

export type TxFilters = {
  entityIds: number[];
  month?: string;
  type?: string;
  status?: "aberto" | "pago" | "vencido";
  categoryId?: number;
  q?: string;
  statementId?: number;
  /** Esconde os itens de fatura pagos em conjunto (para listas de contas em aberto). */
  groupStatements?: boolean;
  today: string;
};

export async function listTransactions(f: TxFilters, limit = 300) {
  if (!f.entityIds.length) return [];
  const conds: SQL[] = [inArray(t.entityId, f.entityIds)];
  if (f.month) {
    const { start, end } = monthRange(f.month);
    conds.push(gte(t.dueDate, start), lte(t.dueDate, end));
  }
  if (f.type === "receita" || f.type === "despesa") conds.push(eq(t.type, f.type));
  if (f.status === "aberto") conds.push(isNull(t.paidDate));
  if (f.status === "pago") conds.push(isNotNull(t.paidDate));
  if (f.status === "vencido") conds.push(isNull(t.paidDate), sql`${t.dueDate} < ${f.today}`);
  if (f.categoryId) conds.push(eq(t.categoryId, f.categoryId));
  if (f.statementId) conds.push(eq(t.cardStatementId, f.statementId));
  if (f.groupStatements) conds.push(notStatementItem);
  if (f.q) {
    const like = `%${f.q}%`;
    conds.push(or(ilike(t.description, like), ilike(t.counterparty, like), ilike(t.notes, like))!);
  }
  return db
    .select({ tx: t, entity: schema.entities, category: schema.categories, account: schema.accounts })
    .from(t)
    .innerJoin(schema.entities, eq(schema.entities.id, t.entityId))
    .leftJoin(schema.categories, eq(schema.categories.id, t.categoryId))
    .leftJoin(schema.accounts, eq(schema.accounts.id, t.accountId))
    .where(and(...conds))
    .orderBy(asc(t.dueDate), asc(t.id))
    .limit(limit);
}

/** DRE simplificada por categoria para uma operação e um intervalo de meses. */
export async function dre(entityId: number, months: string[]) {
  const start = monthRange(months[0]).start;
  const end = monthRange(months[months.length - 1]).end;
  return db
    .select({
      categoryId: t.categoryId,
      categoryName: sql<string>`coalesce(${schema.categories.name}, 'Sem categoria')`,
      dreGroup: sql<string>`coalesce(${schema.categories.dreGroup}, 'operacional')`,
      type: t.type,
      month: sql<string>`to_char(${t.dueDate}, 'YYYY-MM')`,
      total: sql<number>`sum(${t.amountCents})::bigint`.mapWith(Number),
    })
    .from(t)
    .leftJoin(schema.categories, eq(schema.categories.id, t.categoryId))
    .where(and(eq(t.entityId, entityId), gte(t.dueDate, start), lte(t.dueDate, end)))
    .groupBy(t.categoryId, schema.categories.name, schema.categories.dreGroup, t.type, sql`to_char(${t.dueDate}, 'YYYY-MM')`);
}

export async function categoriesFor(entityIds: number[]) {
  if (!entityIds.length) return [];
  return db
    .select()
    .from(schema.categories)
    .where(and(inArray(schema.categories.entityId, entityIds), eq(schema.categories.active, true)))
    .orderBy(asc(schema.categories.type), asc(schema.categories.name));
}

export async function accountsFor(entityIds: number[]) {
  if (!entityIds.length) return [];
  return db
    .select()
    .from(schema.accounts)
    .where(and(inArray(schema.accounts.entityId, entityIds), eq(schema.accounts.active, true)))
    .orderBy(asc(schema.accounts.name));
}
