import { requireUser, visibleEntityIds } from "@/lib/auth";
import { LEVEL } from "@/lib/permissions";
import { accountsFor, categoriesFor } from "@/lib/queries";
import { scopeEntityIds } from "@/lib/selection";
import { todayISO } from "@/lib/dates";
import { PageHeader, Empty } from "@/components/ui";
import { TxForm } from "@/components/TxForm";

export default async function NewTx() {
  const user = await requireUser();
  const ids = visibleEntityIds(user, "lancamentos", LEVEL.CREATE);
  const scope = await scopeEntityIds(user, "lancamentos");
  const [cats, accs] = await Promise.all([categoriesFor(ids), accountsFor(ids)]);
  return (
    <>
      <PageHeader title="Novo lançamento" subtitle="Receita, despesa ou conta a pagar/receber" />
      <main className="p-6">
        {ids.length === 0 ? (
          <Empty title="Sem permissão para lançar">Peça ao administrador o nível “Lançar”.</Empty>
        ) : (
          <TxForm
            entities={user.entities.filter((e) => ids.includes(e.id))}
            categories={cats}
            accounts={accs}
            defaultEntityId={scope.length === 1 && ids.includes(scope[0]) ? scope[0] : undefined}
            today={todayISO()}
          />
        )}
      </main>
    </>
  );
}
