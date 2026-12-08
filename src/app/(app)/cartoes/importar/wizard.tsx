"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { parseStatementFile, type ParsedItem } from "@/lib/import/parse";
import { suggest, REVIEW_THRESHOLD, type RuleLite, type CategoryLite, type Suggestion } from "@/lib/import/classify";
import { confirmImport } from "@/app/actions/cards";
import { formatBRL } from "@/lib/money";
import { formatDateShort, monthLabel } from "@/lib/dates";

type Card = { id: number; name: string; entityId: number; dueDay: number | null; closingDay: number | null };
type Ent = { id: number; name: string; color: string; slug: string; kind: string };
type Row = ParsedItem & {
  key: number;
  entityId: number | null;
  categoryId: number | null;
  include: boolean;
  suggestion: Suggestion;
  touched: boolean;
};

function nextDue(dueDay: number | null): { due: string; ref: string } {
  const now = new Date();
  const day = dueDay ?? 10;
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  if (now.getDate() > day) {
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  const last = new Date(y, m, 0).getDate();
  const due = `${y}-${String(m).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
  return { due, ref: due.slice(0, 7) };
}

export function ImportWizard({ cards, entities, categories, rules }: { cards: Card[]; entities: Ent[]; categories: CategoryLite[]; rules: RuleLite[] }) {
  const router = useRouter();
  const [cardId, setCardId] = useState(cards[0].id);
  const card = cards.find((c) => c.id === cardId)!;
  const init = nextDue(card.dueDay);
  const [dueDate, setDueDate] = useState(init.due);
  const [refMonth, setRefMonth] = useState(init.ref);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [filter, setFilter] = useState<"todos" | "revisar" | "outras" | "parcelados">("todos");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function onFile(f: File) {
    setError(null);
    const text = await f.text();
    const res = parseStatementFile(f.name, text, Number(dueDate.slice(0, 4)));
    setFileName(f.name);
    setWarnings(res.warnings);
    setRows(
      res.items.map((it, i) => {
        const s = suggest(it.description, rules, categories, entities, card.entityId);
        return {
          ...it,
          key: i,
          entityId: it.kind === "pagamento" ? card.entityId : s.entityId,
          categoryId: s.categoryId,
          include: it.kind !== "pagamento",
          suggestion: s,
          touched: false,
        };
      }),
    );
  }

  function update(key: number, patch: Partial<Row>) {
    setError(null);
    setRows((rs) =>
      rs.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch, touched: true };
        // Trocou a operação: tenta manter a categoria pelo nome.
        if (patch.entityId !== undefined && patch.entityId !== r.entityId) {
          const curName = categories.find((c) => c.id === r.categoryId)?.name ?? r.suggestion.categoryName;
          next.categoryId = categories.find((c) => c.entityId === patch.entityId && c.name === curName)?.id ?? null;
        }
        return next;
      }),
    );
  }

  const included = rows.filter((r) => r.include && r.kind !== "pagamento");
  const needsReview = (r: Row) => r.include && r.kind !== "pagamento" && (!r.entityId || (!r.touched && r.suggestion.confidence < REVIEW_THRESHOLD));
  const total = included.reduce((s, r) => s + r.amountCents, 0);
  const autoCount = included.filter((r) => r.suggestion.confidence >= REVIEW_THRESHOLD).length;
  const reviewCount = rows.filter(needsReview).length;
  const other = included.filter((r) => r.entityId && r.entityId !== card.entityId);
  const byEntity = entities.map((e) => ({ e, total: included.filter((r) => r.entityId === e.id).reduce((s, r) => s + r.amountCents, 0) })).filter((x) => x.total);

  const visible = useMemo(() => {
    if (filter === "revisar") return rows.filter(needsReview);
    if (filter === "outras") return rows.filter((r) => r.entityId && r.entityId !== card.entityId);
    if (filter === "parcelados") return rows.filter((r) => r.installment);
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, filter, card.entityId]);

  function submit() {
    setError(null);
    if (included.some((r) => !r.entityId)) {
      setError("Defina a operação dos itens marcados como “revisar”.");
      setFilter("revisar");
      return;
    }
    start(async () => {
      const res = await confirmImport({
        accountId: cardId,
        dueDate,
        referenceMonth: refMonth,
        fileName,
        items: rows.map((r) => ({
          date: r.date,
          description: r.description,
          amountCents: r.amountCents,
          installment: r.installment,
          entityId: r.entityId,
          categoryId: r.categoryId,
          include: r.include,
          kind: r.kind,
        })),
      });
      if (!res.ok) setError(res.message);
      else router.push(`/cartoes/fatura/${res.statementId}`);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 text-[12.5px]">
        <Step n={1} on={!rows.length} done={!!rows.length}>Enviar arquivo</Step>
        <span className="w-10 h-px bg-[#c2c2c2]" />
        <Step n={2} on={!!rows.length}>Revisar e confirmar</Step>
      </div>

      <div className="grid lg:grid-cols-[340px_1fr] gap-4">
        <div className="card space-y-3">
          <div>
            <label className="label">Cartão</label>
            <select className="input" value={cardId} onChange={(e) => {
              const c = cards.find((x) => x.id === Number(e.target.value))!;
              setCardId(c.id);
              const n = nextDue(c.dueDay);
              setDueDate(n.due); setRefMonth(n.ref);
            }}>
              {cards.map((c) => <option key={c.id} value={c.id}>{c.name} ({entities.find((e) => e.id === c.entityId)?.name ?? "—"})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Vencimento</label>
              <input type="date" className="input" value={dueDate} onChange={(e) => { setDueDate(e.target.value); setRefMonth(e.target.value.slice(0, 7)); }} />
            </div>
            <div>
              <label className="label">Fatura de</label>
              <input type="month" className="input" value={refMonth} onChange={(e) => setRefMonth(e.target.value)} />
            </div>
          </div>
          <label className="block border-[1.5px] border-dashed border-[#b6d5f8] bg-[#f5f9ff] rounded-xl p-5 text-center text-ink2 cursor-pointer hover:bg-[#eef5fe]">
            <input type="file" accept=".csv,.ofx,.txt" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
            <div className="text-2xl mb-1">⇡</div>
            <div className="font-semibold text-ink">{fileName ?? "Escolher arquivo da fatura"}</div>
            <div className="text-xs mt-1">CSV ou OFX exportado do app/site do banco</div>
          </label>
          {warnings.length > 0 && (
            <details className="text-xs text-[#8a5a00]">
              <summary>{warnings.length} aviso(s) na leitura</summary>
              <ul className="list-disc ml-4 mt-1">{warnings.slice(0, 20).map((w, i) => <li key={i}>{w}</li>)}</ul>
            </details>
          )}
          <p className="text-[11.5px] text-ink3">PDF chega na próxima fase, com leitura por IA. Itens de outras operações viram <b>reembolso</b> para o titular do cartão.</p>
        </div>

        {rows.length > 0 ? (
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 content-start">
            <Stat label="Total a lançar" value={formatBRL(total)} hint={`${included.length} itens · fatura de ${monthLabel(refMonth, true)}`} />
            <Stat label="Classificados automaticamente" value={`${autoCount} de ${included.length}`} hint={`${rules.length} regras aprendidas`} />
            <Stat label="Precisam de revisão" value={String(reviewCount)} hint="sem operação ou baixa confiança" tone={reviewCount ? "warn" : undefined} />
            <div className="card">
              <div className="text-xs text-ink2 mb-2">Separação por operação</div>
              <div className="flex h-3 gap-[2px] rounded overflow-hidden">
                {byEntity.filter((x) => x.total > 0).map((x) => <div key={x.e.id} style={{ width: `${(x.total / Math.max(total, 1)) * 100}%`, background: x.e.color }} />)}
              </div>
              <div className="mt-2 space-y-0.5">
                {byEntity.map((x) => (
                  <div key={x.e.id} className="flex items-center gap-1.5 text-xs"><i className="size-2.5 rounded-sm inline-block" style={{ background: x.e.color }} />{x.e.name}<b className="ml-auto num">{formatBRL(x.total)}</b></div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="card grid place-items-center text-center text-ink2 text-sm">
            <div>
              <div className="font-semibold text-ink mb-1">Como funciona</div>
              1. Baixe a fatura em CSV ou OFX no app do banco.<br />
              2. Envie aqui: o sistema sugere operação e categoria de cada compra.<br />
              3. Corrija o que precisar. Cada correção vira regra para as próximas faturas.
            </div>
          </div>
        )}
      </div>

      {rows.length > 0 && (
        <div className="card p-3">
          <div className="flex items-center justify-between mb-2 gap-3 flex-wrap">
            <h3 className="font-semibold">Revisar lançamentos</h3>
            <div className="flex gap-1.5">
              {([
                ["todos", `Todos (${rows.length})`],
                ["revisar", `⚠ Revisar (${reviewCount})`],
                ["outras", `Outras operações (${other.length})`],
                ["parcelados", `Parcelados (${rows.filter((r) => r.installment).length})`],
              ] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setFilter(k)} className={`btn btn-sm !rounded-full ${filter === k ? "!bg-ink !text-white !border-ink" : ""}`}>{l}</button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th w-8"></th><th className="th">Data</th><th className="th">Descrição</th><th className="th text-right">Valor</th>
                  <th className="th">Parcela</th><th className="th">Operação</th><th className="th">Categoria</th><th className="th">Sugestão</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const cats = categories.filter((c) => c.entityId === r.entityId);
                  const flag = needsReview(r);
                  return (
                    <tr key={r.key} className={flag ? "bg-[#fffaf0]" : r.include ? "" : "opacity-50"}>
                      <td className="td"><input type="checkbox" checked={r.include} disabled={r.kind === "pagamento"} onChange={(e) => update(r.key, { include: e.target.checked })} aria-label="Incluir" /></td>
                      <td className="td num text-ink2">{formatDateShort(r.date)}</td>
                      <td className="td">
                        {r.description}
                        {r.kind === "pagamento" && <span className="pill pill-gray ml-2">pagamento da fatura anterior (ignorado)</span>}
                        {r.kind === "credito" && <span className="pill pill-blue ml-2">estorno/crédito</span>}
                      </td>
                      <td className={`td text-right num font-medium ${r.amountCents < 0 ? "text-good" : ""}`}>{formatBRL(r.amountCents)}</td>
                      <td className="td text-ink2">{r.installment ?? "—"}</td>
                      <td className="td">
                        <select className="input !py-1 !text-xs w-[130px]" value={r.entityId ?? ""} onChange={(e) => update(r.key, { entityId: Number(e.target.value) || null })} disabled={r.kind === "pagamento"}>
                          <option value="">Escolher…</option>
                          {entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                        </select>
                      </td>
                      <td className="td">
                        <select className="input !py-1 !text-xs w-[180px]" value={r.categoryId ?? ""} onChange={(e) => update(r.key, { categoryId: Number(e.target.value) || null })} disabled={!r.entityId || r.kind === "pagamento"}>
                          <option value="">— Sem categoria —</option>
                          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </td>
                      <td className="td whitespace-nowrap">
                        {r.touched ? <span className="pill pill-blue">✎ ajustado</span>
                          : flag ? <span className="pill pill-warn">⚠ revisar</span>
                          : r.suggestion.source === "regra" ? <span className="pill pill-violet">✦ regra aprendida</span>
                          : r.suggestion.source === "palavra-chave" ? <span className="pill pill-violet">✦ {Math.round(r.suggestion.confidence * 100)}%</span>
                          : <span className="pill pill-gray">—</span>}
                        {r.entityId && r.entityId !== card.entityId && r.include && <span className="pill pill-violet ml-1">↺ reembolso</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between mt-3 gap-3 flex-wrap">
            <span className="text-xs text-ink2">Ao confirmar, o sistema aprende: estabelecimento → operação e categoria.</span>
            <div className="flex items-center gap-3">
              {error && <span className="text-crit text-xs">{error}</span>}
              <button type="button" className="btn btn-primary" disabled={pending || !included.length} onClick={submit}>
                {pending ? "Lançando…" : `Confirmar e lançar ${included.length} itens →`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Step({ n, on, done, children }: { n: number; on?: boolean; done?: boolean; children: React.ReactNode }) {
  return (
    <span className={`flex items-center gap-2 ${on ? "font-semibold text-ink" : "text-ink2"}`}>
      <b className={`grid place-items-center size-[22px] rounded-full text-[11px] ${done ? "bg-good text-white" : on ? "bg-brand text-white" : "bg-[#eef0f3]"}`}>{done ? "✓" : n}</b>
      {children}
    </span>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "warn" }) {
  return (
    <div className="card">
      <div className="text-xs text-ink2">{label}</div>
      <div className={`text-2xl font-bold my-1 ${tone === "warn" ? "text-[#8a5a00]" : ""}`}>{value}</div>
      {hint && <div className="text-[11.5px] text-ink2">{hint}</div>}
    </div>
  );
}
