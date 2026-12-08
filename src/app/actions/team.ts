"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { requireOwner, hashPassword } from "@/lib/auth";
import { MODULES, PROFILES } from "@/lib/permissions";
import { parseMoney } from "@/lib/money";
import { audit } from "@/lib/audit";
import type { ActionState } from "./transactions";

export type InviteState = (ActionState & { tempPassword?: string; email?: string }) | null;

const inviteSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome"),
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  jobTitle: z.string().trim().optional(),
  profile: z.string().optional(),
});

export async function inviteMember(_: InviteState, form: FormData): Promise<InviteState> {
  const owner = await requireOwner();
  const parsed = inviteSchema.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const d = parsed.data;
  const exists = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${d.email}`);
  if (exists.length) return { ok: false, message: "Já existe um membro com este e-mail." };
  const entityIds = form.getAll("entities").map(Number).filter(Boolean);
  const tempPassword = randomBytes(6).toString("base64url");
  const [user] = await db
    .insert(schema.users)
    .values({
      name: d.name,
      email: d.email,
      jobTitle: d.jobTitle || null,
      passwordHash: await hashPassword(tempPassword),
      mustChangePassword: true,
    })
    .returning();
  const profile = d.profile ? PROFILES[d.profile] : undefined;
  if (profile && entityIds.length) {
    await db.insert(schema.permissions).values(
      entityIds.flatMap((entityId) =>
        MODULES.map((m) => ({
          userId: user.id,
          entityId,
          module: m.key,
          level: Math.min(profile.levels[m.key] ?? 0, m.maxLevel),
          approvalLimitCents: m.key === "lancamentos" ? (profile.approvalLimitCents ?? null) : null,
        })),
      ),
    );
  }
  await audit(owner.id, "equipe.convidar", `adicionou ${d.name} (${profile?.label ?? "sem perfil"})`, null, { userId: user.id });
  revalidatePath("/equipe");
  return { ok: true, message: "Membro criado.", tempPassword, email: d.email };
}

export async function savePermissions(_: ActionState, form: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const userId = Number(form.get("userId"));
  const [target] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  if (!target || target.isOwner) return { ok: false, message: "Usuário inválido." };
  const entities = await db.select().from(schema.entities);
  const changes: string[] = [];
  const before = await db.select().from(schema.permissions).where(eq(schema.permissions.userId, userId));
  const rows = entities.flatMap((e) =>
    MODULES.map((m) => {
      const level = Math.max(0, Math.min(Number(form.get(`lvl_${e.id}_${m.key}`) ?? 0), m.maxLevel));
      const limitRaw = form.get(`lim_${e.id}`);
      const approvalLimitCents =
        m.key === "lancamentos" && limitRaw && String(limitRaw).trim() ? parseMoney(String(limitRaw)) : null;
      const prev = before.find((b) => b.entityId === e.id && b.module === m.key);
      if ((prev?.level ?? 0) !== level) changes.push(`${e.name} › ${m.label}: ${prev?.level ?? 0} → ${level}`);
      return { userId, entityId: e.id, module: m.key, level, approvalLimitCents };
    }),
  );
  await db.transaction(async (tx) => {
    await tx.delete(schema.permissions).where(eq(schema.permissions.userId, userId));
    await tx.insert(schema.permissions).values(rows);
  });
  await audit(
    owner.id,
    "equipe.permissoes",
    `alterou permissões de ${target.name}${changes.length ? ` (${changes.length} mudança${changes.length > 1 ? "s" : ""})` : ""}`,
    null,
    { userId, changes },
  );
  revalidatePath("/equipe");
  return { ok: true, message: "Permissões salvas." };
}

export async function setMemberActive(form: FormData) {
  const owner = await requireOwner();
  const userId = Number(form.get("userId"));
  const active = form.get("active") === "1";
  const [target] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  if (!target || target.isOwner) return;
  await db.update(schema.users).set({ active }).where(eq(schema.users.id, userId));
  if (!active) await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
  await audit(owner.id, active ? "equipe.ativar" : "equipe.desativar", `${active ? "reativou" : "desativou"} ${target.name}`);
  revalidatePath("/equipe");
}

export async function resetMemberPassword(_: InviteState, form: FormData): Promise<InviteState> {
  const owner = await requireOwner();
  const userId = Number(form.get("userId"));
  const [target] = await db.select().from(schema.users).where(and(eq(schema.users.id, userId)));
  if (!target || target.isOwner) return { ok: false, message: "Usuário inválido." };
  const tempPassword = randomBytes(6).toString("base64url");
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(tempPassword), mustChangePassword: true })
    .where(eq(schema.users.id, userId));
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
  await audit(owner.id, "equipe.senha", `gerou nova senha para ${target.name}`);
  return { ok: true, message: "Nova senha gerada.", tempPassword, email: target.email };
}
