import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./form";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  return (
    <main className="min-h-screen grid place-items-center bg-side p-6">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 text-white font-bold text-lg mb-6 justify-center">
          <span className="grid place-items-center size-9 rounded-lg bg-gradient-to-br from-[#257de0] to-[#00b894]">◆</span>
          Central Financeira
        </div>
        <div className="card p-6">
          <h1 className="text-base font-semibold mb-1">Entrar</h1>
          <p className="text-ink2 text-xs mb-5">Use o e-mail e a senha que você recebeu.</p>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
