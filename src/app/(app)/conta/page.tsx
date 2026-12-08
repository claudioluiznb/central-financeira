import { requireUser } from "@/lib/auth";
import { MODULES, LEVELS, levelFor } from "@/lib/permissions";
import { PageHeader, Dot } from "@/components/ui";
import { PasswordForm } from "./form";

export default async function Conta({ searchParams }: { searchParams: Promise<{ trocar?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Minha conta" subtitle={user.email} />
      <main className="p-6 grid lg:grid-cols-2 gap-4 items-start">
        <div className="card">
          <h3 className="font-semibold mb-1">Trocar senha</h3>
          {(sp.trocar || user.mustChangePassword) && <p className="text-xs text-[#8a5a00] mb-3">Por segurança, defina uma senha nova antes de continuar.</p>}
          <PasswordForm />
        </div>
        <div className="card">
          <h3 className="font-semibold mb-2">Meus acessos</h3>
          {user.isOwner ? (
            <p className="text-[13px]">Você é o proprietário: acesso total a todas as operações.</p>
          ) : (
            <table className="w-full">
              <thead><tr><th className="th">Módulo</th>{user.entities.map((e) => <th key={e.id} className="th"><span className="flex items-center gap-1.5"><Dot color={e.color} />{e.name}</span></th>)}</tr></thead>
              <tbody>
                {MODULES.map((m) => (
                  <tr key={m.key}>
                    <td className="td">{m.label}</td>
                    {user.entities.map((e) => <td key={e.id} className="td text-ink2">{LEVELS[levelFor(user, e.id, m.key)].label}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </>
  );
}
