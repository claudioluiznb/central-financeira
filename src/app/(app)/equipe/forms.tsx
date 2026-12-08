"use client";

import { useActionState, useState } from "react";
import { inviteMember, savePermissions, resetMemberPassword } from "@/app/actions/team";
import { MODULES, LEVELS, PROFILES } from "@/lib/permissions";

type Ent = { id: number; name: string; color: string; kind: string };

const LEVEL_STYLE = ["bg-[#f1f2f4] text-[#8a909b]", "bg-[#e4effc] text-[#1b64be]", "bg-[#dff6f0] text-[#00745d]", "bg-[#fdeee5] text-[#b2491a]", "bg-[#ece8fc] text-[#5136c4]"];

export function PermissionMatrix({
  userId,
  entities,
  initial,
  limits,
}: {
  userId: number;
  entities: Ent[];
  initial: Record<string, number>;
  limits: Record<number, string>;
}) {
  const [state, action, pending] = useActionState(savePermissions, null);
  const [levels, setLevels] = useState(initial);
  const applyProfile = (entityId: number, key: string) => {
    const p = key === "__none" ? { levels: {} as Record<string, number> } : PROFILES[key];
    if (!p) return;
    setLevels((l) => {
      const n = { ...l };
      for (const m of MODULES) n[`${entityId}_${m.key}`] = Math.min((p.levels as Record<string, number>)[m.key] ?? 0, m.maxLevel);
      return n;
    });
  };
  return (
    <form action={action}>
      <input type="hidden" name="userId" value={userId} />
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th className="th">Módulo</th>
              {entities.map((e) => (
                <th key={e.id} className="th">
                  <span className="flex items-center gap-1.5"><i className="size-2 rounded-full inline-block" style={{ background: e.color }} />{e.name}</span>
                  <select className="input !py-0.5 !text-[11px] mt-1 !w-auto" defaultValue="" onChange={(ev) => { applyProfile(e.id, ev.target.value); ev.target.value = ""; }}>
                    <option value="">Aplicar perfil…</option>
                    {Object.entries(PROFILES).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
                    <option value="__none">Remover acesso</option>
                  </select>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <tr key={m.key}>
                <td className="td min-w-[180px]">{m.label}</td>
                {entities.map((e) => {
                  const k = `${e.id}_${m.key}`;
                  const v = levels[k] ?? 0;
                  return (
                    <td key={e.id} className="td">
                      <select
                        name={`lvl_${k}`}
                        value={v}
                        onChange={(ev) => setLevels((l) => ({ ...l, [k]: Number(ev.target.value) }))}
                        className={`rounded-md px-2 py-1 text-[11.5px] font-semibold border-0 cursor-pointer ${LEVEL_STYLE[v]}`}
                      >
                        {LEVELS.filter((l) => l.value <= m.maxLevel).map((l) => <option key={l.value} value={l.value}>{e.kind === "pessoal" && l.value === 0 ? "🔒 Sem acesso" : l.label}</option>)}
                      </select>
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr>
              <td className="td">Limite para baixar pagamentos<div className="text-[11px] text-ink3">vale para o nível “Aprovar”; vazio = sem limite</div></td>
              {entities.map((e) => (
                <td key={e.id} className="td">
                  <input name={`lim_${e.id}`} defaultValue={limits[e.id] ?? ""} placeholder="R$ sem limite" className="input !py-1 !text-xs w-[130px]" inputMode="decimal" />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3 mt-3">
        <button className="btn btn-primary" disabled={pending}>Salvar permissões</button>
        {state && <span className={`text-xs ${state.ok ? "text-good" : "text-crit"}`}>{state.message}</span>}
      </div>
    </form>
  );
}


export function InviteForm({ entities }: { entities: Ent[] }) {
  const [state, action, pending] = useActionState(inviteMember, null);
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label">Nome</label><input name="name" className="input" required /></div>
        <div><label className="label">E-mail</label><input name="email" type="email" className="input" required /></div>
        <div><label className="label">Função</label><input name="jobTitle" className="input" placeholder="Ex.: Financeiro" /></div>
        <div>
          <label className="label">Perfil inicial</label>
          <select name="profile" className="input" defaultValue="financeiro">
            {Object.entries(PROFILES).map(([k, p]) => <option key={k} value={k}>{p.label}: {p.description}</option>)}
          </select>
        </div>
      </div>
      <div>
        <div className="label">Nas operações</div>
        <div className="flex gap-4">
          {entities.map((e) => (
            <label key={e.id} className="flex items-center gap-1.5 text-[13px]">
              <input type="checkbox" name="entities" value={e.id} defaultChecked={e.kind !== "pessoal"} /> {e.name}
            </label>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={pending}>Criar acesso</button>
        {state && !state.ok && <span className="text-crit text-xs">{state.message}</span>}
      </div>
      {state?.ok && state.tempPassword && <TempPassword email={state.email!} password={state.tempPassword} />}
    </form>
  );
}

export function ResetPassword({ userId }: { userId: number }) {
  const [state, action, pending] = useActionState(resetMemberPassword, null);
  return (
    <form action={action} className="inline">
      <input type="hidden" name="userId" value={userId} />
      <button className="btn btn-sm" disabled={pending}>Gerar nova senha</button>
      {state?.ok && state.tempPassword && <TempPassword email={state.email!} password={state.tempPassword} />}
    </form>
  );
}

function TempPassword({ email, password }: { email: string; password: string }) {
  return (
    <div className="mt-3 rounded-lg bg-[#fff4d6] p-3 text-[12.5px]">
      Envie estes dados para a pessoa. A senha aparece <b>só agora</b> e ela troca no primeiro acesso.
      <div className="mt-1 font-mono">E-mail: {email}<br />Senha provisória: <b>{password}</b></div>
    </div>
  );
}
