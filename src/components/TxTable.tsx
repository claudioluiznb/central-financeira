import Link from "next/link";
import type { CurrentUser } from "@/lib/auth";
import { can, canSettle, LEVEL } from "@/lib/permissions";
import { formatDate } from "@/lib/dates";
import { Dot, Money } from "./ui";
import { settleTransaction, reopenTransaction, deleteTransaction } from "@/app/actions/transactions";
import type { listTransactions } from "@/lib/queries";

type Row = Awaited<ReturnType<typeof listTransactions>>[number];

export function TxTable({
  rows,
  user,
  accounts,
  today,
  showEntity = true,
}: {
  rows: Row[];
  user: CurrentUser;
  accounts: { id: number; name: string; entityId: number; type: string }[];
  today: string;
  showEntity?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr>
            <th className="th">Vencimento</th>
            <th className="th">Descrição</th>
            <th className="th">Categoria</th>
            <th className="th">Conta</th>
            <th className="th text-right">Valor</th>
            <th className="th">Situação</th>
            <th className="th w-0"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ tx, entity, category, account }) => {
            const canEdit = can(user, tx.entityId, "lancamentos", LEVEL.CREATE) && (!tx.paidDate || canSettle(user, tx.entityId, tx.amountCents));
            const settle = canSettle(user, tx.entityId, tx.amountCents);
            const canDelete =
              can(user, tx.entityId, "lancamentos", LEVEL.ADMIN) ||
              (tx.createdBy === user.id && !tx.paidDate && can(user, tx.entityId, "lancamentos", LEVEL.CREATE));
            const overdue = !tx.paidDate && tx.dueDate < today;
            const payAccounts = accounts.filter((a) => a.entityId === tx.entityId && a.type !== "cartao");
            // Compras no cartão da própria operação são quitadas juntas, em "Pagar fatura".
            const paidViaStatement = !!tx.cardStatementId && !tx.isReimbursement;
            return (
              <tr key={tx.id} className="hover:bg-[#fafbfc]">
                <td className="td text-ink2 num whitespace-nowrap">{formatDate(tx.dueDate)}</td>
                <td className="td">
                  <div className="flex items-center gap-2">
                    {showEntity && <Dot color={entity.color} />}
                    <span className="font-medium">{tx.description}</span>
                    {tx.installment && <span className="pill pill-gray">{tx.installment}</span>}
                    {tx.isReimbursement && <span className="pill pill-violet" title={tx.notes ?? ""}>↺ reembolso</span>}
                  </div>
                  {tx.counterparty && <div className="text-[11.5px] text-ink3 ml-[17px]">{tx.counterparty}</div>}
                </td>
                <td className="td text-ink2">{category?.name ?? <span className="text-ink3">—</span>}</td>
                <td className="td text-ink2 whitespace-nowrap">{account?.name ?? <span className="text-ink3">—</span>}</td>
                <td className={`td text-right num font-semibold whitespace-nowrap ${(tx.type === "receita") !== (tx.amountCents < 0) ? "text-good" : ""}`}>
                  {(tx.type === "receita") !== (tx.amountCents < 0) ? "+" : "−"}<Money cents={Math.abs(tx.amountCents)} />
                  {tx.amountCents < 0 && <span className="pill pill-gray ml-1">estorno</span>}
                </td>
                <td className="td whitespace-nowrap">
                  {tx.paidDate ? (
                    <span className="pill pill-good">✓ {tx.type === "receita" ? "recebido" : "pago"} {formatDate(tx.paidDate).slice(0, 5)}</span>
                  ) : paidViaStatement ? (
                    <span className="pill pill-gray">na fatura do cartão</span>
                  ) : overdue ? (
                    <span className="pill pill-crit">⚠ vencido</span>
                  ) : (
                    <span className="pill pill-gray">em aberto</span>
                  )}
                </td>
                <td className="td whitespace-nowrap">
                  <div className="flex items-center gap-1 justify-end">
                    {!tx.paidDate && settle && !paidViaStatement && (
                      <details className="relative">
                        <summary className="btn btn-sm list-none">Baixar</summary>
                        <form action={settleTransaction} className="absolute right-0 z-20 mt-1 w-64 card shadow-lg space-y-2">
                          <input type="hidden" name="id" value={tx.id} />
                          <label className="label">Conta</label>
                          <select name="accountId" className="input" defaultValue={payAccounts.some((a) => a.id === tx.accountId) ? (tx.accountId ?? "") : ""} required>
                            <option value="">Escolha…</option>
                            {payAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                          </select>
                          <label className="label">Data</label>
                          <input type="date" name="paidDate" className="input" defaultValue={today} />
                          <button className="btn btn-primary w-full">Confirmar {tx.type === "receita" ? "recebimento" : "pagamento"}</button>
                        </form>
                      </details>
                    )}
                    {tx.paidDate && settle && (
                      <form action={reopenTransaction}>
                        <input type="hidden" name="id" value={tx.id} />
                        <button className="btn btn-sm" title="Voltar para em aberto">Reabrir</button>
                      </form>
                    )}
                    {canEdit && <Link href={`/lancamentos/${tx.id}`} className="btn btn-sm">Editar</Link>}
                    {canDelete && (
                      <form action={deleteTransaction}>
                        <input type="hidden" name="id" value={tx.id} />
                        <button className="btn btn-sm btn-danger" title="Excluir">✕</button>
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
