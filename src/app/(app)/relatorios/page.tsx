import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { scopeEntityIds } from "@/lib/selection";
import { dre } from "@/lib/queries";
import { addMonths, currentMonth, monthLabel } from "@/lib/dates";
import { PageHeader, Empty, Dot } from "@/components/ui";
import { MonthPicker } from "@/components/MonthPicker";

const GROUPS: { key: string; label: string; type: "receita" | "despesa" }[] = [
  { key: "receita", label: "Receita bruta", type: "receita" },
  { key: "imposto", label: "(−) Impostos", type: "despesa" },
  { key: "custo", label: "(−) Custos diretos", type: "despesa" },
  { key: "pessoal", label: "(−) Pessoal", type: "despesa" },
  { key: "operacional", label: "(−) Despesas operacionais", type: "despesa" },
  { key: "financeiro", label: "(−) Despesas financeiras", type: "despesa" },
];

const fmt = (c: number) => (c === 0 ? "—" : (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export default async function Relatorios({ searchParams }: { searchParams: Promise<{ op?: string; mes?: string; n?: string }> }) {
  const user = await requireUser();
  const ids = await scopeEntityIds(user, "relatorios");
  const sp = await searchParams;
  const entities = user.entities.filter((e) => ids.includes(e.id));
  if (!entities.length) return (<><PageHeader title="DRE & Relatórios" /><div className="p-6"><Empty title="Sem acesso a relatórios" /></div></>);
  const entity = entities.find((e) => e.slug === sp.op) ?? entities[0];
  const end = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : currentMonth();
  const n = [3, 6, 12].includes(Number(sp.n)) ? Number(sp.n) : 6;
  const months = Array.from({ length: n }, (_, i) => addMonths(end, i - n + 1));
  const rows = await dre(entity.id, months);
  const pessoal = entity.kind === "pessoal";

  const val = (filter: (r: (typeof rows)[number]) => boolean, m?: string) =>
    rows.filter((r) => filter(r) && (!m || r.month === m)).reduce((s, r) => s + (r.type === "receita" ? r.total : -r.total), 0);
  const cols = [...months, undefined];
  const inResult = (r: (typeof rows)[number]) => r.dreGroup !== "investimento";

  type Line = { label: string; values: number[]; kind: "group" | "item" | "total"; };
  const lines: Line[] = [];
  for (const g of GROUPS) {
    const inGroup = (r: (typeof rows)[number]) => r.dreGroup === g.key && inResult(r);
    if (!rows.some(inGroup)) continue;
    lines.push({ label: pessoal && g.key === "receita" ? "Entradas" : g.label, kind: "group", values: cols.map((m) => val(inGroup, m)) });
    const cats = [...new Set(rows.filter(inGroup).map((r) => `${r.type}|${r.categoryName}`))].sort();
    for (const c of cats) {
      const [type, name] = c.split("|");
      lines.push({ label: name, kind: "item", values: cols.map((m) => val((r) => inGroup(r) && r.categoryName === name && r.type === type, m)) });
    }
    if (g.key === "custo") lines.push({ label: "= Lucro bruto", kind: "total", values: cols.map((m) => val((r) => inResult(r) && ["receita", "imposto", "custo"].includes(r.dreGroup), m)) });
  }
  lines.push({ label: pessoal ? "= Sobra do período" : "= Resultado líquido", kind: "total", values: cols.map((m) => val(inResult, m)) });
  const invest = rows.filter((r) => r.dreGroup === "investimento");
  const receitaTotal = val((r) => r.dreGroup === "receita" && inResult(r));
  const resultadoTotal = val(inResult);

  const qs = (p: Record<string, string>) => `/relatorios?${new URLSearchParams({ op: entity.slug, mes: end, n: String(n), ...p })}`;
  return (
    <>
      <PageHeader title="DRE & Relatórios" subtitle={`${entity.name} · ${monthLabel(months[0], true)} a ${monthLabel(end, true)} · regime de competência`}>
        <MonthPicker month={end} />
      </PageHeader>
      <main className="p-6 space-y-4">
        <div className="flex gap-2 flex-wrap items-center">
          {entities.map((e) => (
            <Link key={e.id} href={qs({ op: e.slug })} className={`btn ${e.id === entity.id ? "!bg-ink !text-white !border-ink" : ""}`}><Dot color={e.color} /> {e.name}</Link>
          ))}
          <span className="w-px h-6 bg-line mx-2" />
          {[3, 6, 12].map((k) => (
            <Link key={k} href={qs({ n: String(k) })} className={`btn btn-sm ${k === n ? "!bg-ink !text-white !border-ink" : ""}`}>{k} meses</Link>
          ))}
        </div>
        <div className="card p-2 overflow-x-auto">
          {rows.length === 0 ? (
            <Empty title="Sem lançamentos no período" />
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th min-w-[240px]">Conta</th>
                  {months.map((m) => <th key={m} className="th text-right">{monthLabel(m)}/{m.slice(2, 4)}</th>)}
                  <th className="th text-right">Total</th>
                  <th className="th text-right">% receita</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={i} className={l.kind === "total" ? "bg-[#f6f8fb]" : ""}>
                    <td className={`td ${l.kind === "item" ? "pl-6 text-ink2" : "font-semibold"}`}>{l.label}</td>
                    {l.values.map((v, j) => (
                      <td key={j} className={`td text-right num ${l.kind !== "item" ? "font-semibold" : "text-ink2"} ${l.kind === "total" ? (v < 0 ? "text-crit" : "text-good") : ""}`}>{fmt(Math.abs(v) * (l.kind === "total" ? Math.sign(v) : 1))}</td>
                    ))}
                    <td className="td text-right num text-ink3">{receitaTotal ? `${((Math.abs(l.values[l.values.length - 1]) / receitaTotal) * 100).toFixed(1).replace(".", ",")}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {invest.length > 0 && (
          <div className="card text-[13px]">
            <b>Fora do resultado:</b> aportes em investimentos no período somam{" "}
            <span className="num font-semibold">R$ {fmt(invest.reduce((s, r) => s + r.total, 0))}</span>. Eles movimentam patrimônio, não são gasto.
          </div>
        )}
        <p className="text-xs text-ink3">Resultado do período: R$ {fmt(resultadoTotal)}. Os lançamentos entram no mês do vencimento, pagos ou não.</p>
      </main>
    </>
  );
}
