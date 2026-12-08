import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { scopeEntityIds } from "@/lib/selection";
import { accountsFor, listTransactions, openStatements } from "@/lib/queries";
import { formatDate, todayISO } from "@/lib/dates";
import { PageHeader, Empty, Money, Dot } from "@/components/ui";
import { TxTable } from "@/components/TxTable";

export default async function Contas({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const user = await requireUser();
  const ids = await scopeEntityIds(user, "lancamentos");
  const sp = await searchParams;
  const type = sp.tipo === "receita" ? "receita" : "despesa";
  const today = todayISO();
  const in7 = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  const [rows, accs, statements] = await Promise.all([
    listTransactions({ entityIds: ids, type, status: "aberto", groupStatements: true, today }, 1000),
    accountsFor(ids),
    type === "despesa" ? openStatements(ids) : Promise.resolve([]),
  ]);
  const groups = [
    { title: "Vencidos", rows: rows.filter((r) => r.tx.dueDate < today), tone: "text-crit" },
    { title: "Próximos 7 dias", rows: rows.filter((r) => r.tx.dueDate >= today && r.tx.dueDate <= in7), tone: "text-[#8a5a00]" },
    { title: "Mais adiante", rows: rows.filter((r) => r.tx.dueDate > in7), tone: "text-ink" },
  ];
  const sum = (rs: typeof rows) => rs.reduce((s, r) => s + r.tx.amountCents, 0);
  return (
    <>
      <PageHeader title="Pagar & receber" subtitle="Contas em aberto, por vencimento">
        <Link href="/lancamentos/novo" className="btn btn-primary">+ Nova conta</Link>
      </PageHeader>
      <main className="p-6 space-y-4">
        <div className="flex gap-2">
          <Link href="/contas" className={`btn ${type === "despesa" ? "!bg-ink !text-white !border-ink" : ""}`}>A pagar</Link>
          <Link href="/contas?tipo=receita" className={`btn ${type === "receita" ? "!bg-ink !text-white !border-ink" : ""}`}>A receber</Link>
        </div>
        <div className="grid grid-cols-3 gap-4">
          {groups.map((g) => (
            <div className="card" key={g.title}>
              <div className="text-xs text-ink2">{g.title} · {g.rows.length} {g.rows.length === 1 ? "conta" : "contas"}</div>
              <div className={`text-xl font-bold mt-1 ${g.tone}`}><Money cents={sum(g.rows)} /></div>
            </div>
          ))}
        </div>
        {statements.length > 0 && (
          <section className="card">
            <h3 className="font-semibold mb-1">Faturas de cartão em aberto</h3>
            <table className="w-full">
              <tbody>
                {statements.map((s) => (
                  <tr key={s.statement.id}>
                    <td className="td num text-ink2 w-28">{formatDate(s.statement.dueDate)}</td>
                    <td className="td"><span className="flex items-center gap-2"><Dot color={s.entity.color} />Fatura {s.card.name}</span></td>
                    <td className="td text-right font-semibold">−<Money cents={s.openCents} /></td>
                    <td className="td w-0">
                      {s.statement.dueDate < today ? <span className="pill pill-crit">⚠ vencida</span> : null}
                    </td>
                    <td className="td w-0"><Link href="/cartoes" className="btn btn-sm">Pagar fatura</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        {rows.length === 0 && statements.length === 0 && <div className="card"><Empty title={`Nenhuma conta ${type === "despesa" ? "a pagar" : "a receber"} em aberto`}>Tudo em dia.</Empty></div>}
        {groups.filter((g) => g.rows.length).map((g) => (
          <section className="card p-2" key={g.title}>
            <h3 className={`font-semibold px-2 pt-2 ${g.tone}`}>{g.title}</h3>
            <TxTable rows={g.rows} user={user} accounts={accs} today={today} showEntity={ids.length > 1} />
          </section>
        ))}
      </main>
    </>
  );
}
