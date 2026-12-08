import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser, visibleEntityIds } from "@/lib/auth";
import { LEVEL } from "@/lib/permissions";
import { categoriesFor } from "@/lib/queries";
import { PageHeader, Empty } from "@/components/ui";
import { ImportWizard } from "./wizard";

export default async function Importar() {
  const user = await requireUser();
  const cardEntityIds = visibleEntityIds(user, "cartoes", LEVEL.CREATE);
  const targetIds = visibleEntityIds(user, "lancamentos", LEVEL.CREATE);
  const cards = cardEntityIds.length
    ? await db
        .select()
        .from(schema.accounts)
        .where(and(inArray(schema.accounts.entityId, cardEntityIds), eq(schema.accounts.type, "cartao"), eq(schema.accounts.active, true)))
    : [];
  const [cats, rules] = await Promise.all([
    categoriesFor(targetIds),
    targetIds.length ? db.select().from(schema.importRules).where(inArray(schema.importRules.entityId, targetIds)) : [],
  ]);
  return (
    <>
      <PageHeader title="Importar fatura de cartão" subtitle="Leia o arquivo, revise as sugestões e lance tudo de uma vez">
        <Link href="/cartoes" className="btn">← Voltar</Link>
      </PageHeader>
      <main className="p-6">
        {cards.length === 0 ? (
          <div className="card">
            <Empty title="Nenhum cartão disponível">
              Cadastre um cartão em <Link className="text-brand font-semibold" href="/cadastros">Contas & categorias</Link> ou peça permissão de lançar em Cartões.
            </Empty>
          </div>
        ) : (
          <ImportWizard
            cards={cards.map((c) => ({ id: c.id, name: c.name, entityId: c.entityId, dueDay: c.cardDueDay, closingDay: c.cardClosingDay }))}
            entities={user.entities.filter((e) => targetIds.includes(e.id)).map((e) => ({ id: e.id, name: e.name, color: e.color, slug: e.slug, kind: e.kind }))}
            categories={cats.filter((c) => c.type === "despesa").map((c) => ({ id: c.id, entityId: c.entityId, name: c.name, type: c.type }))}
            rules={rules.map((r) => ({ pattern: r.pattern, entityId: r.entityId, categoryId: r.categoryId }))}
          />
        )}
      </main>
    </>
  );
}
