"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { createSession, destroySession, verifyPassword, hashPassword, requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import type { ActionState } from "./transactions";

// Proteção simples contra tentativa de senha em massa (por e-mail, em memória).
const attempts = new Map<string, { count: number; until: number }>();

export type LoginState = { ok: boolean; message: string; email?: string } | null;

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const a = attempts.get(email);
  if (a && a.count >= 5 && a.until > Date.now()) {
    return { ok: false, message: "Muitas tentativas. Aguarde alguns minutos.", email };
  }
  const [user] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email}`);
  const valid = user && user.active && (await verifyPassword(password, user.passwordHash));
  if (!valid) {
    const cur = attempts.get(email) ?? { count: 0, until: 0 };
    attempts.set(email, { count: cur.count + 1, until: Date.now() + 10 * 60_000 });
    return { ok: false, message: "E-mail ou senha incorretos.", email };
  }
  attempts.delete(email);
  await createSession(user.id);
  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, user.id));
  await audit(user.id, "login", "entrou no sistema");
  redirect(user.mustChangePassword ? "/conta?trocar=1" : "/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function changePassword(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (next.length < 8) return { ok: false, message: "A nova senha precisa ter pelo menos 8 caracteres." };
  if (next !== confirm) return { ok: false, message: "A confirmação não confere." };
  const [row] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
  if (!(await verifyPassword(current, row.passwordHash))) return { ok: false, message: "Senha atual incorreta." };
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(next), mustChangePassword: false })
    .where(eq(schema.users.id, user.id));
  // Encerra as outras sessões.
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
  await createSession(user.id);
  await audit(user.id, "senha.trocar", "trocou a própria senha");
  revalidatePath("/", "layout");
  // Troca obrigatória do primeiro acesso: segue direto para o sistema.
  if (row.mustChangePassword) redirect("/");
  return { ok: true, message: "Senha alterada." };
}
