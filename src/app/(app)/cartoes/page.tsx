import Link from "next/link";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can, canSettle, LEVEL } from "@/lib/permissions";
import { scopeEntityIds } from "@/lib/selection";
import { accountsFor } from "@/lib/queries";
import { formatDate, monthLabel, todayISO } from "@/lib/dates";
import { PageHeader, Empty, Money, Dot } from "@/components/ui";
import { payStatement, deleteStatement } from "@/app/actions/cards";

export default async function Cartoes() {
  const user = await requireUser();
  const ids = await scopeEntityIds(user, "cartoes");
  const cards = ids.length
    ? await db
        .select()
        .from(schema.accounts)
        .where(and(inArray(schema.accounts.entityId, ids), eq(schema.accounts.type, "cartao"), eq(schema.accounts.active, true)))
    : [];
  const statements = cards.length
    ? await db
        .select({
          st: schema.cardStatements,
          openCents: sql<number>`coalesce((select sum(t.amount_cents) from transactions t join accounts a on a.id = card_statements.account_id where t.card_statement_id = card_statements.id and t.entity_id = a.entity_id and t.paid_date is null),0)::bigint`.mapWith(Number),
          reimbCents: sql<number>`coalesce((select sum(t.amount_cents) from transactions t where t.card_statement_id = card_statements.id and t.is_reimbursement),0)::bigint`.mapWith(Number),
        })
        .from(schema.cardStatements)
        .where(inArray(schema.cardStatements.accountId, cards.map((c) => c.id)))
        .orderBy(desc(schema.cardStatements.referenceMonth))
    : [];
  const bankAccounts = (await accountsFor(ids)).filter((a) => a.type !== "cartao" && a.type !== "investimento");
  const canImport = ids.some((id) => can(user, id, "cartoes", LEVEL.CREATE));
  const today = todayISO();

  return (
    <>
      <PageHeader title="Cartões de crédito" subtitle="Faturas importadas e separadas por operação">
        {canImport && <Link href="/cartoes/importar" className="btn btn-primary">⇡ Importar fatura</Link>}
      </PageHeader>
      <main className="p-6 space-y-4">
        {cards.length === 0 && (
          <div className="card">
            <Empty title="Nenhum cartão cadastrado">
              Cadastre seus cartões em <Link className="text-brand font-semibold" href="/cadastros">Contas & categorias</Link> (tipo “Cartão de crédito”).
            </Empty>
          </div>
        )}
        {cards.map((card) => {
          const entity = user.entities.find((e) => e.id === card.entityId)!;
          const sts = statements.filter((s) => s.st.accountId === card.id);
          const banks = bankAccounts.filter((a) => a.entityId === card.entityId);
          return (
            <section key={card.id} className="card">
              <div className="flex items-center gap-3 mb-2">
                <div className="grid place-items-center size-9 rounded-lg bg-[#eef5fe] text-brand">▭</div>
                <div>
                  <div className="font-semibold flex items-center gap-2">{card.name} <span className="pill pill-gray"><Dot color={entity.color} size={7} /> {entity.name}</span></div>
                  <div className="text-xs text-ink2">
                    Fecha dia {card.cardClosingDay ?? "—"} · vence dia {card.cardDueDay ?? "—"}
                    {card.cardLimitCents ? <> · limite <Money cents={card.cardLimitCents} /></> : null}
                  </div>
                </div>
              </div>
              {sts.length === 0 ? (
                <p className="text-xs text-ink2 py-3">Nenhuma fatura importada ainda.</p>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className="th">Fatura</th><th className="th">Vencimento</th><th className="th text-right">Total</th>
                      <th className="th text-right">Outras operações</th><th className="th">Situação</th><th className="th w-0"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sts.map(({ st, openCents, reimbCents }) => {
                      const paid = openCents === 0;
                      return (
                        <tr key={st.id}>
                          <td className="td">
                            <Link href={`/cartoes/fatura/${st.id}`} className="font-semibold text-brand">{monthLabel(st.referenceMonth, true)}</Link>
                            <div className="text-[11px] text-ink3">{st.itemCount} itens{st.fileName ? ` · ${st.fileName}` : ""}</div>
                          </td>
                          <td className="td num">{formatDate(st.dueDate)}</td>
                          <td className="td text-right font-semibold"><Money cents={st.totalCents} /></td>
                          <td className="td text-right">{reimbCents ? <span className="pill pill-violet">↺ <Money cents={reimbCents} /></span> : "—"}</td>
                          <td className="td">
                            {paid ? <span className="pill pill-good">✓ paga</span> : st.dueDate < today ? <span className="pill pill-crit">vencida</span> : <span className="pill pill-gray">em aberto · <Money cents={openCents} /></span>}
                          </td>
                          <td className="td whitespace-nowrap">
                            <div className="flex gap-1 justify-end">
                              {!paid && canSettle(user, card.entityId, openCents) && banks.length > 0 && (
                                <details className="relative">
                                  <summary className="btn btn-sm list-none">Pagar fatura</summary>
                                  <form action={payStatement} className="absolute right-0 z-20 mt-1 w-64 card shadow-lg space-y-2">
                                    <input type="hidden" name="statementId" value={st.id} />
                                    <label className="label">Pago com a conta</label>
                                    <select name="accountId" className="input" required>
                                      {banks.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                                    </select>
                                    <label className="label">Data</label>
                                    <input type="date" name="paidDate" defaultValue={today} className="input" />
                                    <button className="btn btn-primary w-full">Confirmar <Money cents={openCents} /></button>
                                  </form>
                                </details>
                              )}
                              {can(user, card.entityId, "cartoes", LEVEL.ADMIN) && (
                                <form action={deleteStatement}>
                                  <input type="hidden" name="statementId" value={st.id} />
                                  <button className="btn btn-sm btn-danger" title="Excluir fatura e seus lançamentos">✕</button>
                                </form>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </section>
          );
        })}
      </main>
    </>
  );
}
