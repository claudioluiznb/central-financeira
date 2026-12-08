"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { saveTransaction } from "@/app/actions/transactions";

type Opt = { id: number; name: string };
type Props = {
  entities: (Opt & { color: string })[];
  categories: (Opt & { entityId: number; type: string })[];
  accounts: (Opt & { entityId: number; type: string })[];
  initial?: {
    id: number;
    entityId: number;
    type: string;
    description: string;
    counterparty: string | null;
    amount: string;
    categoryId: number | null;
    accountId: number | null;
    dueDate: string;
    paidDate: string | null;
    notes: string | null;
  };
  defaultEntityId?: number;
  today: string;
};

export function TxForm({ entities, categories, accounts, initial, defaultEntityId, today }: Props) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveTransaction, null);
  const [entityId, setEntityId] = useState<number>(initial?.entityId ?? defaultEntityId ?? entities[0]?.id);
  const [type, setType] = useState(initial?.type ?? "despesa");
  const [paid, setPaid] = useState(!!initial?.paidDate);
  const cats = useMemo(() => categories.filter((c) => c.entityId === entityId && c.type === type), [categories, entityId, type]);
  const accs = useMemo(() => accounts.filter((a) => a.entityId === entityId && a.type !== "cartao"), [accounts, entityId]);

  useEffect(() => {
    if (state?.ok) {
      router.push("/lancamentos");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={action} className="card max-w-3xl grid grid-cols-2 gap-4 p-6">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="col-span-2 flex gap-2">
        {(["despesa", "receita"] as const).map((t) => (
          <label key={t} className={`btn flex-1 ${type === t ? (t === "despesa" ? "!bg-[#fdeaea] !border-crit !text-crit" : "!bg-[#e3f5e6] !border-good !text-good") : ""}`}>
            <input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
            {t === "despesa" ? "− Despesa / conta a pagar" : "+ Receita / conta a receber"}
          </label>
        ))}
      </div>
      <div>
        <label className="label">Operação</label>
        <select name="entityId" className="input" value={entityId} onChange={(e) => setEntityId(Number(e.target.value))}>
          {entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Valor (R$)</label>
        <input name="amount" className="input num" inputMode="decimal" placeholder="0,00" defaultValue={initial?.amount} required />
      </div>
      <div className="col-span-2">
        <label className="label">Descrição</label>
        <input name="description" className="input" defaultValue={initial?.description} placeholder="Ex.: Lote de 120 maquininhas" required />
      </div>
      <div>
        <label className="label">Categoria</label>
        <select name="categoryId" className="input" defaultValue={initial?.categoryId ?? ""} key={`${entityId}-${type}`}>
          <option value="">— Sem categoria —</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label">{type === "despesa" ? "Fornecedor / favorecido" : "Cliente / pagador"}</label>
        <input name="counterparty" className="input" defaultValue={initial?.counterparty ?? ""} />
      </div>
      <div>
        <label className="label">Vencimento / competência</label>
        <input name="dueDate" type="date" className="input" defaultValue={initial?.dueDate ?? today} required />
      </div>
      <div>
        <label className="label">Conta</label>
        <select name="accountId" className="input" defaultValue={initial?.accountId ?? ""} key={entityId}>
          <option value="">— Definir no pagamento —</option>
          {accs.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </div>
      <div className="col-span-2 flex items-center gap-6 flex-wrap">
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="paid" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
          Já foi {type === "despesa" ? "pago" : "recebido"}
        </label>
        {paid && (
          <label className="flex items-center gap-2 text-[13px]">
            em <input type="date" name="paidDate" className="input w-auto" defaultValue={initial?.paidDate ?? today} />
          </label>
        )}
        {!initial && (
          <label className="flex items-center gap-2 text-[13px]">
            Repetir por
            <input type="number" name="repeat" min={1} max={60} defaultValue={1} className="input w-20" />
            mês(es)
          </label>
        )}
      </div>
      <div className="col-span-2">
        <label className="label">Observações</label>
        <textarea name="notes" className="input min-h-16" defaultValue={initial?.notes ?? ""} />
      </div>
      <div className="col-span-2 flex items-center gap-3">
        <button className="btn btn-primary" disabled={pending}>{pending ? "Salvando…" : "Salvar lançamento"}</button>
        <button type="button" className="btn" onClick={() => router.back()}>Cancelar</button>
        {state && !state.ok && <span className="text-crit text-xs">{state.message}</span>}
      </div>
    </form>
  );
}
