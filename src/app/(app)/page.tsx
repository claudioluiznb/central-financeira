import Link from "next/link";
import { requireUser, visibleEntityIds } from "@/lib/auth";
import { scopeEntityIds, selectedSlug } from "@/lib/selection";
import { accountBalances, entitySummaries, monthlyResults, upcoming } from "@/lib/queries";
import { addMonths, currentMonth, formatDateShort, monthLabel, todayISO } from "@/lib/dates";
import { PageHeader, Kpi, Delta, Dot, Money, Empty } from "@/components/ui";
import { GroupedBars, Legend } from "@/components/charts";
import { MonthPicker } from "@/components/MonthPicker";
import { redirect } from "next/navigation";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const user = await requireUser();
  const ids = await scopeEntityIds(user, "painel");
  if (!ids.length) {
    // Sem acesso ao painel: vai para a primeira tela permitida.
    if (visibleEntityIds(user, "lancamentos").length) redirect("/lancamentos");
    if (visibleEntityIds(user, "cartoes").length) redirect("/cartoes");
    return (
      <>
        <PageHeader title="Visão geral" />
        <div className="p-6"><Empty title="Você ainda não tem acesso a nenhuma operação.">Peça ao administrador para liberar.</Empty></div>
      </>
    );
  }
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : currentMonth();
  const prev = addMonths(month, -1);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
  const entities = user.entities.filter((e) => ids.includes(e.id));
  const companies = entities.filter((e) => e.kind === "empresa");

  const [summ, prevSumm, balances, series, due] = await Promise.all([
    entitySummaries(ids, month),
    entitySummaries(ids, prev),
    accountBalances(ids),
    monthlyResults(ids, months),
    upcoming(
      ids.filter((id) => visibleEntityIds(user, "lancamentos").includes(id)),
      new Date(Date.now() + 15 * 86400_000).toISOString().slice(0, 10),
    ),
  ]);

  const sumOf = (rows: typeof summ, key: "receita" | "despesa" | "resultado", list = companies) =>
    rows.filter((r) => list.some((e) => e.id === r.entityId)).reduce((s, r) => s + r[key], 0);
  const cashOf = (entityId: number) =>
    balances.filter((b) => b.entityId === entityId && b.type !== "investimento").reduce((s, b) => s + b.balanceCents, 0);
  const totalCash = entities.reduce((s, e) => s + cashOf(e.id), 0);
  const invested = balances.filter((b) => b.type === "investimento").reduce((s, b) => s + b.balanceCents, 0);
  const receita = sumOf(summ, "receita");
  const resultado = sumOf(summ, "resultado");
  const slug = await selectedSlug();
  const scopeLabel = slug === "all" || entities.length > 1 ? "Consolidado" : entities[0].name;
  const today = todayISO();

  return (
    <>
      <PageHeader title="Visão geral" subtitle={`${scopeLabel} · ${monthLabel(month, true)}`}>
        <MonthPicker month={month} />
        {visibleEntityIds(user, "lancamentos", 2).length > 0 && (
          <Link href="/lancamentos/novo" className="btn btn-primary">+ Novo lançamento</Link>
        )}
      </PageHeader>
      <main className="p-6 space-y-4">
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <Kpi
            label="Caixa disponível"
            value={<Money cents={totalCash} compact />}
            hint={entities.map((e) => `${e.name} ${(cashOf(e.id) / 100000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`).join(" · ")}
          />
          {companies.length > 0 ? (
            <>
              <Kpi label={`Receita ${companies.length > 1 ? "das empresas" : "da empresa"} (mês)`} value={<Money cents={receita} compact />} hint={<><Delta current={receita} previous={sumOf(prevSumm, "receita")} /> vs {monthLabel(prev)}</>} />
              <Kpi
                label="Resultado das empresas"
                value={<Money cents={resultado} compact className={resultado < 0 ? "text-crit" : ""} />}
                hint={<><Delta current={resultado} previous={sumOf(prevSumm, "resultado")} /> vs {monthLabel(prev)}{receita > 0 && ` · margem ${((resultado / receita) * 100).toFixed(1).replace(".", ",")}%`}</>}
              />
            </>
          ) : (
            <>
              <Kpi label="Entradas do mês" value={<Money cents={sumOf(summ, "receita", entities)} compact />} />
              <Kpi label="Saídas do mês" value={<Money cents={sumOf(summ, "despesa", entities)} compact />} />
            </>
          )}
          {balances.some((b) => b.type === "investimento") ? (
            <Kpi label="Investimentos" value={<Money cents={invested} compact />} hint="saldo das contas de investimento" />
          ) : (
            <Kpi label="Despesas do mês" value={<Money cents={sumOf(summ, "despesa", entities)} compact />} hint={<><Delta current={sumOf(summ, "despesa", entities)} previous={sumOf(prevSumm, "despesa", entities)} invert /> vs {monthLabel(prev)}</>} />
          )}
        </section>

        <section className={`grid gap-4 ${entities.length >= 3 ? "lg:grid-cols-3" : entities.length === 2 ? "lg:grid-cols-2" : ""}`}>
          {entities.map((e) => {
            const s = summ.find((x) => x.entityId === e.id)!;
            const pessoal = e.kind === "pessoal";
            const margin = s.receita > 0 ? Math.max(0, Math.min(100, (s.resultado / s.receita) * 100)) : 0;
            return (
              <div className="card" key={e.id}>
                <div className="flex items-center gap-2 font-semibold text-[13.5px]">
                  <Dot color={e.color} /> {e.name}
                  <span className={`ml-auto pill ${pessoal ? "pill-good" : "pill-blue"}`}>{pessoal ? "🔒 privado" : e.description?.split(/,| e /)[0]}</span>
                </div>
                <div className="grid grid-cols-3 mt-3 text-[11px] text-ink2">
                  <div>{pessoal ? "Entradas" : "Receita"}<b className="block text-[15px] text-ink mt-0.5"><Money cents={s.receita} compact /></b></div>
                  <div>{pessoal ? "Saídas" : "Despesas"}<b className="block text-[15px] text-ink mt-0.5"><Money cents={s.despesa} compact /></b></div>
                  <div>{pessoal ? "Sobra" : "Resultado"}<b className="block text-[15px] mt-0.5"><Money cents={s.resultado} compact signed /></b></div>
                </div>
                <div className="h-1.5 rounded bg-[#eef0f3] mt-3 overflow-hidden"><div className="h-full rounded" style={{ width: `${margin}%`, background: e.color }} /></div>
                <div className="text-[11px] text-ink2 mt-1.5">
                  {pessoal ? "Sobra" : "Margem"} {s.receita > 0 ? `${((s.resultado / s.receita) * 100).toFixed(0)}%` : "—"} · caixa <Money cents={cashOf(e.id)} compact />
                </div>
              </div>
            );
          })}
        </section>

        <section className="grid lg:grid-cols-[1.5fr_1fr] gap-4">
          <div className="card">
            <div className="flex justify-between items-start gap-4">
              <div>
                <h3 className="font-semibold text-[13.5px]">Resultado mensal por operação</h3>
                <div className="text-[11.5px] text-ink2 mb-2">R$ mil · por competência (vencimento){entities.some((e) => e.kind === "pessoal") && " · Pessoal = sobra do mês"}</div>
              </div>
              {entities.length > 1 && <Legend items={entities.map((e) => ({ label: e.name, color: e.color }))} />}
            </div>
            <GroupedBars
              labels={months.map((m) => monthLabel(m))}
              series={entities.map((e) => ({
                name: e.name,
                color: e.color,
                values: months.map((m) => series.find((r) => r.entityId === e.id && r.month === m)?.resultado ?? 0),
              }))}
            />
          </div>
          <div className="card">
            <div className="flex justify-between items-center mb-1">
              <h3 className="font-semibold text-[13.5px]">Vencimentos (próximos 15 dias)</h3>
              <Link href="/contas" className="text-xs text-brand font-semibold">Ver todos</Link>
            </div>
            {due.length === 0 ? (
              <Empty title="Nada vencendo">Nenhuma conta em aberto nos próximos 15 dias.</Empty>
            ) : (
              <table className="w-full">
                <tbody>
                  {due.map((tx) => (
                    <tr key={tx.key}>
                      <td className="td text-ink2 w-12">{formatDateShort(tx.dueDate)}</td>
                      <td className="td">
                        <Link href={tx.href} className="flex items-center gap-2 hover:underline"><Dot color={tx.entity.color} /><span className="truncate max-w-[210px]">{tx.description}</span></Link>
                      </td>
                      <td className={`td text-right num ${tx.type === "receita" ? "text-good" : ""}`}>
                        {tx.type === "receita" ? "+" : "−"}<Money cents={tx.amountCents} />
                      </td>
                      <td className="td">
                        {tx.dueDate < today ? <span className="pill pill-crit">vencido</span> : tx.dueDate === today ? <span className="pill pill-warn">hoje</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
