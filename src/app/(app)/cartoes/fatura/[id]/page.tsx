import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser, visibleEntityIds } from "@/lib/auth";
import { accountsFor, listTransactions } from "@/lib/queries";
import { formatDate, monthLabel, todayISO } from "@/lib/dates";
import { PageHeader, Money, Dot } from "@/components/ui";
import { SplitBar } from "@/components/charts";
import { TxTable } from "@/components/TxTable";

export default async function Fatura({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [st] = await db.select().from(schema.cardStatements).where(eq(schema.cardStatements.id, Number(id) || 0));
  if (!st) notFound();
  const [card] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, st.accountId));
  if (!visibleEntityIds(user, "cartoes").includes(card.entityId)) notFound();
  // Mostra só os itens das operações que o usuário pode ver.
  const ids = visibleEntityIds(user, "lancamentos");
  const [rows, accs] = await Promise.all([
    listTransactions({ entityIds: ids, statementId: st.id, today: todayISO() }, 5000),
    accountsFor(ids),
  ]);
  const byEntity = user.entities
    .map((e) => ({ e, total: rows.filter((r) => r.tx.entityId === e.id).reduce((s, r) => s + r.tx.amountCents, 0) }))
    .filter((x) => x.total !== 0);
  const hidden = st.itemCount - rows.length;
  return (
    <>
      <PageHeader title={`Fatura ${monthLabel(st.referenceMonth, true)}`} subtitle={`${card.name} · vence ${formatDate(st.dueDate)}`}>
        <Link href="/cartoes" className="btn">← Voltar</Link>
      </PageHeader>
      <main className="p-6 space-y-4">
        <div className="grid lg:grid-cols-[1fr_1.4fr] gap-4">
          <div className="card">
            <div className="text-xs text-ink2">Total da fatura</div>
            <div className="text-2xl font-bold mt-1"><Money cents={st.totalCents} /></div>
            <div className="text-xs text-ink2 mt-1">{st.itemCount} itens{hidden > 0 && ` · ${hidden} de operações que você não vê`}</div>
          </div>
          <div className="card">
            <div className="text-xs text-ink2 mb-2">Separação por operação</div>
            <SplitBar parts={byEntity.map((x) => ({ label: x.e.name, color: x.e.color, value: x.total }))} />
            <div className="mt-2 space-y-1">
              {byEntity.map((x) => (
                <div key={x.e.id} className="flex items-center gap-2 text-[12.5px]">
                  <Dot color={x.e.color} /> {x.e.name}
                  {x.e.id !== card.entityId && <span className="pill pill-violet">reembolsar o titular</span>}
                  <span className="ml-auto font-semibold"><Money cents={x.total} /></span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="card p-2">
          <TxTable rows={rows} user={user} accounts={accs} today={todayISO()} />
        </div>
      </main>
    </>
  );
}
