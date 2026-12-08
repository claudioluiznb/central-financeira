"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { changePassword } from "@/app/actions/auth";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  const router = useRouter();
  // Atualiza a tela depois de trocar a senha.
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  return (
    <form action={action} className="space-y-3 max-w-sm">
      <div><label className="label">Senha atual</label><input name="current" type="password" className="input" required autoComplete="current-password" /></div>
      <div><label className="label">Nova senha (mín. 8 caracteres)</label><input name="next" type="password" className="input" required minLength={8} autoComplete="new-password" /></div>
      <div><label className="label">Confirmar nova senha</label><input name="confirm" type="password" className="input" required autoComplete="new-password" /></div>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={pending}>Salvar nova senha</button>
        {state && <span className={`text-xs ${state.ok ? "text-good" : "text-crit"}`}>{state.message}</span>}
      </div>
    </form>
  );
}
