import { asc, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser, visibleEntityIds } from "@/lib/auth";
import { can, LEVEL } from "@/lib/permissions";
import { scopeEntityIds } from "@/lib/selection";
import { accountBalances } from "@/lib/queries";
import { PageHeader, Money, Dot } from "@/components/ui";
import { toggleAccount, toggleCategory } from "@/app/actions/settings";
import { AccountForm, CategoryForm } from "./forms";

const TYPE_LABEL: Record<string, string> = { corrente: "Conta corrente", poupanca: "Poupança", caixa: "Caixa", investimento: "Investimento", cartao: "Cartão de crédito" };
const GROUP_LABEL: Record<string, string> = { receita: "Receita", imposto: "Impostos", custo: "Custos", pessoal: "Pessoal", operacional: "Operacional", financeiro: "Financeiro", investimento: "Investimento" };

export default async function Cadastros() {
  const user = await requireUser();
  const ids = await scopeEntityIds(user, "cadastros");
  const editable = visibleEntityIds(user, "cadastros", LEVEL.CREATE).filter((id) => ids.includes(id));
  const entities = user.entities.filter((e) => ids.includes(e.id));
  const [balances, cats] = await Promise.all([
    accountBalances(ids),
    ids.length ? db.select().from(schema.categories).where(inArray(schema.categories.entityId, ids)).orderBy(asc(schema.categories.type), asc(schema.categories.name)) : [],
  ]);
  const editEntities = user.entities.filter((e) => editable.includes(e.id));
  return (
    <>
      <PageHeader title="Contas & categorias" subtitle="Contas bancárias, cartões, investimentos e plano de categorias" />
      <main className="p-6 grid xl:grid-cols-2 gap-4 items-start">
        <section className="space-y-4">
          <div className="card">
            <h3 className="font-semibold mb-2">Contas</h3>
            <table className="w-full">
              <thead><tr><th className="th">Conta</th><th className="th">Tipo</th><th className="th text-right">Saldo</th><th className="th w-0"></th></tr></thead>
              <tbody>
                {balances.map((a) => {
                  const e = entities.find((x) => x.id === a.entityId)!;
                  return (
                    <tr key={a.id}>
                      <td className="td"><span className="flex items-center gap-2"><Dot color={e.color} />{a.name}</span></td>
                      <td className="td text-ink2">{TYPE_LABEL[a.type]}</td>
                      <td className="td text-right">{a.type === "cartao" ? <span className="text-ink3">—</span> : <Money cents={a.balanceCents} />}</td>
                      <td className="td">
                        {can(user, a.entityId, "cadastros", LEVEL.ADMIN) && (
                          <form action={toggleAccount}><input type="hidden" name="id" value={a.id} /><button className="btn btn-sm">Arquivar</button></form>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {balances.length === 0 && <tr><td className="td text-ink2" colSpan={4}>Nenhuma conta ainda. Cadastre ao lado.</td></tr>}
              </tbody>
            </table>
          </div>
          {editEntities.length > 0 && (
            <div className="card">
              <h3 className="font-semibold mb-3">Nova conta ou cartão</h3>
              <AccountForm entities={editEntities} />
            </div>
          )}
        </section>
        <section className="space-y-4">
          {editEntities.length > 0 && (
            <div className="card">
              <h3 className="font-semibold mb-3">Nova categoria</h3>
              <CategoryForm entities={editEntities} />
            </div>
          )}
          {entities.map((e) => (
            <div className="card" key={e.id}>
              <h3 className="font-semibold mb-2 flex items-center gap-2"><Dot color={e.color} /> Categorias · {e.name}</h3>
              <div className="grid grid-cols-2 gap-x-6">
                {(["receita", "despesa"] as const).map((t) => (
                  <div key={t}>
                    <div className="text-[11px] uppercase tracking-wide text-ink3 mb-1">{t === "receita" ? "Receitas" : "Despesas"}</div>
                    {cats.filter((c) => c.entityId === e.id && c.type === t).map((c) => (
                      <div key={c.id} className={`flex items-center gap-2 py-1 border-b border-[#f0f1f4] text-[12.5px] ${c.active ? "" : "opacity-40 line-through"}`}>
                        <span className="flex-1">{c.name}</span>
                        <span className="text-[10.5px] text-ink3">{GROUP_LABEL[c.dreGroup]}</span>
                        {can(user, e.id, "cadastros", LEVEL.ADMIN) && (
                          <form action={toggleCategory}><input type="hidden" name="id" value={c.id} /><button className="text-[11px] text-ink3 hover:text-ink cursor-pointer" title={c.active ? "Arquivar" : "Reativar"}>{c.active ? "✕" : "↺"}</button></form>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
