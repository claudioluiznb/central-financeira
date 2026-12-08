import Link from "next/link";
import { requireUser, visibleEntityIds } from "@/lib/auth";
import { LEVEL } from "@/lib/permissions";
import { scopeEntityIds } from "@/lib/selection";
import { accountsFor, categoriesFor, listTransactions } from "@/lib/queries";
import { currentMonth, monthLabel, todayISO } from "@/lib/dates";
import { PageHeader, Empty, Money } from "@/components/ui";
import { TxTable } from "@/components/TxTable";

type SP = { mes?: string; tipo?: string; status?: string; cat?: string; q?: string };

export default async function Lancamentos({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const ids = await scopeEntityIds(user, "lancamentos");
  const sp = await searchParams;
  const month = sp.mes === "todos" ? undefined : /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes : currentMonth();
  const today = todayISO();
  const [rows, cats, accs] = await Promise.all([
    listTransactions({
      entityIds: ids,
      month,
      type: sp.tipo,
      status: sp.status as "aberto" | "pago" | "vencido" | undefined,
      categoryId: Number(sp.cat) || undefined,
      q: sp.q?.trim() || undefined,
      today,
    }),
    categoriesFor(ids),
    accountsFor(ids),
  ]);
  const receitas = rows.filter((r) => r.tx.type === "receita").reduce((s, r) => s + r.tx.amountCents, 0);
  const despesas = rows.filter((r) => r.tx.type === "despesa").reduce((s, r) => s + r.tx.amountCents, 0);
  const canCreate = visibleEntityIds(user, "lancamentos", LEVEL.CREATE).length > 0;
  const multi = ids.length > 1;

  return (
    <>
      <PageHeader title="Lançamentos" subtitle={month ? monthLabel(month, true) : "Todos os períodos"}>
        <a className="btn" href={`/api/export?${new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString()}`}>⇣ Exportar CSV</a>
        {canCreate && <Link href="/lancamentos/novo" className="btn btn-primary">+ Novo lançamento</Link>}
      </PageHeader>
      <main className="p-6 space-y-4">
        <form className="card flex flex-wrap gap-3 items-end">
          <div>
            <label className="label">Mês</label>
            <input type="month" name="mes" defaultValue={month ?? ""} className="input w-[150px]" />
          </div>
          <div>
            <label className="label">Tipo</label>
            <select name="tipo" defaultValue={sp.tipo ?? ""} className="input w-[130px]">
              <option value="">Todos</option><option value="receita">Receitas</option><option value="despesa">Despesas</option>
            </select>
          </div>
          <div>
            <label className="label">Situação</label>
            <select name="status" defaultValue={sp.status ?? ""} className="input w-[140px]">
              <option value="">Todas</option><option value="aberto">Em aberto</option><option value="vencido">Vencidos</option><option value="pago">Pagos/recebidos</option>
            </select>
          </div>
          <div>
            <label className="label">Categoria</label>
            <select name="cat" defaultValue={sp.cat ?? ""} className="input w-[220px]">
              <option value="">Todas</option>
              {user.entities.filter((e) => ids.includes(e.id)).map((e) => (
                <optgroup key={e.id} label={e.name}>
                  {cats.filter((c) => c.entityId === e.id).map((c) => <option key={c.id} value={c.id}>{c.type === "receita" ? "+ " : "− "}{c.name}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="label">Buscar</label>
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Descrição, fornecedor, cliente…" className="input" />
          </div>
          <button className="btn btn-primary">Filtrar</button>
          <Link href="/lancamentos?mes=todos" className="btn">Todos os meses</Link>
        </form>

        <div className="grid grid-cols-3 gap-4">
          <div className="card"><div className="text-xs text-ink2">Receitas</div><div className="text-xl font-bold text-good mt-1"><Money cents={receitas} /></div></div>
          <div className="card"><div className="text-xs text-ink2">Despesas</div><div className="text-xl font-bold mt-1"><Money cents={despesas} /></div></div>
          <div className="card"><div className="text-xs text-ink2">Saldo do filtro</div><div className="text-xl font-bold mt-1"><Money cents={receitas - despesas} signed /></div></div>
        </div>

        <div className="card p-2">
          {rows.length === 0 ? (
            <Empty title="Nenhum lançamento encontrado">{canCreate ? "Crie o primeiro lançamento ou importe uma fatura de cartão." : "Ajuste os filtros."}</Empty>
          ) : (
            <TxTable rows={rows} user={user} accounts={accs} today={today} showEntity={multi} />
          )}
          {rows.length >= 300 && <p className="text-xs text-ink2 p-2">Mostrando os primeiros 300. Use os filtros para refinar.</p>}
        </div>
      </main>
    </>
  );
}
