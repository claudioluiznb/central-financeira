import { and, inArray, isNull, lte } from "drizzle-orm";
import { requireUser, visibleEntityIds } from "@/lib/auth";
import { selectedSlug } from "@/lib/selection";
import { Sidebar } from "@/components/Sidebar";
import { db, schema } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import { notStatementItem } from "@/lib/queries";
import { LEVEL } from "@/lib/permissions";
import { PasswordForm } from "./conta/form";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const selected = await selectedSlug();

  // Primeiro acesso com senha provisória: só libera o sistema depois de trocar.
  if (user.mustChangePassword) {
    return (
      <main className="min-h-screen grid place-items-center bg-side p-6">
        <div className="card p-6 w-full max-w-sm">
          <h1 className="font-semibold text-base mb-1">Olá, {user.name.split(" ")[0]}!</h1>
          <p className="text-xs text-ink2 mb-4">Antes de começar, troque a senha provisória por uma sua.</p>
          <PasswordForm />
        </div>
      </main>
    );
  }

  const lanc = visibleEntityIds(user, "lancamentos");
  let overdue = 0;
  if (lanc.length) {
    const rows = await db
      .select({ id: schema.transactions.id })
      .from(schema.transactions)
      .where(
        and(
          inArray(schema.transactions.entityId, lanc),
          isNull(schema.transactions.paidDate),
          lte(schema.transactions.dueDate, todayISO()),
          notStatementItem,
        ),
      );
    overdue = rows.length;
  }

  const has = (m: Parameters<typeof visibleEntityIds>[1], min: number = LEVEL.VIEW) => visibleEntityIds(user, m, min).length > 0;
  const nav = [
    has("painel") && { href: "/", label: "Visão geral", icon: "▦", section: "Gestão" },
    has("lancamentos") && { href: "/lancamentos", label: "Lançamentos", icon: "⇅", section: "Gestão" },
    has("lancamentos") && { href: "/contas", label: "Pagar & receber", icon: "◷", section: "Gestão", badge: overdue },
    has("cartoes") && { href: "/cartoes", label: "Cartões de crédito", icon: "▭", section: "Gestão" },
    has("relatorios") && { href: "/relatorios", label: "DRE & Relatórios", icon: "▥", section: "Análise" },
    has("cadastros") && { href: "/cadastros", label: "Contas & categorias", icon: "⚙", section: "Administração" },
    user.isOwner && { href: "/equipe", label: "Equipe & permissões", icon: "⚿", section: "Administração" },
  ].filter(Boolean) as { href: string; label: string; icon: string; section: string; badge?: number }[];

  const initials = user.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="flex min-h-screen">
      <Sidebar
        entities={user.entities.map((e) => ({ slug: e.slug, name: e.name, color: e.color, kind: e.kind }))}
        selected={selected}
        nav={nav}
        user={{ name: user.name, role: user.isOwner ? "Proprietário" : (user.jobTitle ?? "Membro"), initials }}
      />
      <div className="flex-1 min-w-0 flex flex-col">{children}</div>
    </div>
  );
}
