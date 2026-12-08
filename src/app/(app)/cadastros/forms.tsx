"use client";

import { useActionState, useRef, useEffect, useState } from "react";
import { createAccount, createCategory } from "@/app/actions/settings";

type Ent = { id: number; name: string };

function useResetOnOk(state: { ok: boolean } | null) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return ref;
}

export function AccountForm({ entities }: { entities: Ent[] }) {
  const [state, action, pending] = useActionState(createAccount, null);
  const [type, setType] = useState("corrente");
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={action} className="grid grid-cols-2 gap-3">
      <div>
        <label className="label">Operação</label>
        <select name="entityId" className="input">{entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
      </div>
      <div>
        <label className="label">Tipo</label>
        <select name="type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="corrente">Conta corrente</option>
          <option value="poupanca">Poupança</option>
          <option value="caixa">Caixa / dinheiro</option>
          <option value="investimento">Investimento</option>
          <option value="cartao">Cartão de crédito</option>
        </select>
      </div>
      <div className="col-span-2">
        <label className="label">Nome</label>
        <input name="name" className="input" placeholder={type === "cartao" ? "Ex.: Cartão Black final 4821" : "Ex.: Banco X - conta PJ"} required />
      </div>
      {type === "cartao" ? (
        <>
          <div><label className="label">Dia de fechamento</label><input name="cardClosingDay" type="number" min={1} max={31} className="input" /></div>
          <div><label className="label">Dia de vencimento</label><input name="cardDueDay" type="number" min={1} max={31} className="input" required /></div>
          <div className="col-span-2"><label className="label">Limite (R$)</label><input name="cardLimit" className="input" inputMode="decimal" /></div>
        </>
      ) : (
        <div className="col-span-2"><label className="label">Saldo inicial (R$)</label><input name="initialBalance" className="input" inputMode="decimal" placeholder="0,00" /></div>
      )}
      <div className="col-span-2 flex items-center gap-3">
        <button className="btn btn-primary" disabled={pending}>Adicionar conta</button>
        {state && <span className={`text-xs ${state.ok ? "text-good" : "text-crit"}`}>{state.message}</span>}
      </div>
    </form>
  );
}

export function CategoryForm({ entities }: { entities: Ent[] }) {
  const [state, action, pending] = useActionState(createCategory, null);
  const [type, setType] = useState("despesa");
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={action} className="grid grid-cols-2 gap-3">
      <div>
        <label className="label">Operação</label>
        <select name="entityId" className="input">{entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
      </div>
      <div>
        <label className="label">Tipo</label>
        <select name="type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="despesa">Despesa</option><option value="receita">Receita</option>
        </select>
      </div>
      <div>
        <label className="label">Nome</label>
        <input name="name" className="input" required />
      </div>
      <div>
        <label className="label">Grupo na DRE</label>
        <select name="dreGroup" className="input" key={type} defaultValue={type === "receita" ? "receita" : "operacional"}>
          {type === "receita" ? <option value="receita">Receita</option> : (
            <>
              <option value="imposto">Impostos</option><option value="custo">Custos diretos</option><option value="pessoal">Pessoal</option>
              <option value="operacional">Operacional</option><option value="financeiro">Financeiro</option><option value="investimento">Investimento (fora do resultado)</option>
            </>
          )}
        </select>
      </div>
      <div className="col-span-2 flex items-center gap-3">
        <button className="btn btn-primary" disabled={pending}>Adicionar categoria</button>
        {state && <span className={`text-xs ${state.ok ? "text-good" : "text-crit"}`}>{state.message}</span>}
      </div>
    </form>
  );
}
