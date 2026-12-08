import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser, visibleEntityIds } from "@/lib/auth";
import { LEVEL } from "@/lib/permissions";
import { accountsFor, categoriesFor } from "@/lib/queries";
import { todayISO } from "@/lib/dates";
import { formatNumber } from "@/lib/money";
import { PageHeader } from "@/components/ui";
import { TxForm } from "@/components/TxForm";

export default async function EditTx({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.id, Number(id) || 0));
  const ids = visibleEntityIds(user, "lancamentos", LEVEL.CREATE);
  if (!tx || !ids.includes(tx.entityId)) notFound();
  const [cats, accs] = await Promise.all([categoriesFor(ids), accountsFor(ids)]);
  return (
    <>
      <PageHeader title="Editar lançamento" subtitle={tx.description} />
      <main className="p-6">
        <TxForm
          entities={user.entities.filter((e) => ids.includes(e.id))}
          categories={cats}
          accounts={accs}
          today={todayISO()}
          initial={{
            id: tx.id,
            entityId: tx.entityId,
            type: tx.type,
            description: tx.description,
            counterparty: tx.counterparty,
            amount: formatNumber(tx.amountCents),
            categoryId: tx.categoryId,
            accountId: tx.accountId,
            dueDate: tx.dueDate,
            paidDate: tx.paidDate,
            notes: tx.notes,
          }}
        />
      </main>
    </>
  );
}
