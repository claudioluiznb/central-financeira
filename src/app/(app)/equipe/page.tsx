import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { formatNumber } from "@/lib/money";
import { PageHeader } from "@/components/ui";
import { setMemberActive } from "@/app/actions/team";
import { InviteForm, PermissionMatrix, ResetPassword } from "./forms";

const COLORS = ["#6a4ce2", "#f47230", "#008a17", "#ee7fac", "#5f6672", "#00b894", "#257de0"];

function when(d: Date) {
  const diff = (Date.now() - d.getTime()) / 60000;
  if (diff < 1) return "agora";
  if (diff < 60) return `há ${Math.round(diff)} min`;
  if (diff < 1440) return `há ${Math.round(diff / 60)} h`;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export default async function Equipe({ searchParams }: { searchParams: Promise<{ u?: string; novo?: string }> }) {
  const owner = await requireOwner();
  const sp = await searchParams;
  const [members, entities, log] = await Promise.all([
    db.select().from(schema.users).orderBy(desc(schema.users.isOwner), asc(schema.users.name)),
    db.select().from(schema.entities).orderBy(asc(schema.entities.sortOrder)),
    db
      .select({ log: schema.auditLog, user: schema.users })
      .from(schema.auditLog)
      .leftJoin(schema.users, eq(schema.users.id, schema.auditLog.userId))
      .orderBy(desc(schema.auditLog.createdAt))
      .limit(40),
  ]);
  const others = members.filter((m) => !m.isOwner);
  const selected = sp.novo ? undefined : (others.find((m) => m.id === Number(sp.u)) ?? others[0]);
  const perms = selected ? await db.select().from(schema.permissions).where(eq(schema.permissions.userId, selected.id)) : [];
  const initial: Record<string, number> = {};
  const limits: Record<number, string> = {};
  for (const p of perms) {
    initial[`${p.entityId}_${p.module}`] = p.level;
    if (p.module === "lancamentos" && p.approvalLimitCents != null) limits[p.entityId] = formatNumber(p.approvalLimitCents);
  }
  const ini = (n: string) => n.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <>
      <PageHeader title="Equipe & permissões" subtitle="Quem vê e quem mexe em cada operação">
        <Link href="/equipe?novo=1" className="btn btn-primary">+ Adicionar membro</Link>
      </PageHeader>
      <main className="p-6 grid lg:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start">
        <div className="space-y-4">
        <div className="card">
          <h3 className="font-semibold">Membros ({members.length})</h3>
          <p className="text-xs text-ink2 mb-2">Cada pessoa tem login próprio</p>
          {members.map((m, i) => {
            const on = selected?.id === m.id;
            const body = (
              <div className={`flex items-center gap-2.5 p-2 rounded-lg ${on ? "bg-[#eef5fe] outline outline-[#cce3fd]" : "hover:bg-[#fafbfc]"} ${m.active ? "" : "opacity-50"}`}>
                <span className="grid place-items-center size-8 rounded-full text-white text-xs font-bold" style={{ background: m.isOwner ? "#257de0" : COLORS[i % COLORS.length] }}>{ini(m.name)}</span>
                <span className="min-w-0">
                  <span className="block font-semibold text-[12.8px] truncate">{m.name}</span>
                  <span className="block text-[11.3px] text-ink2 truncate">{m.isOwner ? "Proprietário · acesso total" : `${m.jobTitle ?? "Membro"}${m.active ? "" : " · desativado"}`}</span>
                </span>
              </div>
            );
            return m.isOwner ? <div key={m.id}>{body}</div> : <Link key={m.id} href={`/equipe?u=${m.id}`}>{body}</Link>;
          })}
        </div>

        <div className="card">
          <h3 className="font-semibold">Histórico de ações</h3>
          <p className="text-xs text-ink2 mb-2">Registro permanente, visível só para você</p>
          <div className="max-h-[420px] overflow-y-auto">
            {log.map(({ log: l, user }) => (
              <div key={l.id} className="flex gap-2.5 py-2 border-b border-[#f0f1f4] text-xs leading-snug">
                <time className="text-ink3 w-14 shrink-0">{when(l.createdAt)}</time>
                <div><b>{user?.id === owner.id ? "Você" : (user?.name ?? "Sistema")}</b> {l.summary}</div>
              </div>
            ))}
          </div>
        </div>
        </div>

        <div className="card">
          {!selected ? (
            <>
              <h3 className="font-semibold mb-3">Adicionar membro</h3>
              <InviteForm entities={entities} />
            </>
          ) : (
            <>
              <div className="flex items-center gap-3 mb-3 flex-wrap">
                <span className="grid place-items-center size-10 rounded-full bg-ai text-white font-bold">{ini(selected.name)}</span>
                <div>
                  <div className="font-bold text-[15px]">{selected.name}</div>
                  <div className="text-xs text-ink2">{selected.email} · {selected.jobTitle ?? "Membro"} · {selected.lastLoginAt ? `último acesso ${when(selected.lastLoginAt)}` : "nunca entrou"}</div>
                </div>
                <div className="ml-auto flex gap-2 items-start">
                  <ResetPassword userId={selected.id} />
                  <form action={setMemberActive}>
                    <input type="hidden" name="userId" value={selected.id} />
                    <input type="hidden" name="active" value={selected.active ? "0" : "1"} />
                    <button className={`btn btn-sm ${selected.active ? "btn-danger" : ""}`}>{selected.active ? "Desativar acesso" : "Reativar"}</button>
                  </form>
                </div>
              </div>
              <PermissionMatrix key={selected.id} userId={selected.id} entities={entities} initial={initial} limits={limits} />
              <div className="mt-4 text-[11.5px] text-ink2 leading-relaxed border-t border-line pt-3">
                <b>Níveis:</b> Visualizar = só lê · Lançar = cria e edita em aberto · Aprovar = também dá baixa (até o limite) · Administrar = tudo, inclusive excluir.
                As permissões valem no servidor: a pessoa não vê nem consegue alterar dados das operações sem acesso.
              </div>
            </>
          )}
        </div>

      </main>
    </>
  );
}
