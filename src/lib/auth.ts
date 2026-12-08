import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, asc } from "drizzle-orm";
import { db, schema } from "./db";
import { buildAccessMap, type AccessSubject, type ModuleKey, can, entitiesWith, LEVEL } from "./permissions";

const COOKIE = "cf_session";
const SESSION_DAYS = 14;

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 11);
}

export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.insert(schema.sessions).values({ id: hashToken(token), userId, expiresAt });
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.id, hashToken(token)));
  jar.delete(COOKIE);
}

export type CurrentUser = AccessSubject & {
  id: number;
  name: string;
  email: string;
  jobTitle: string | null;
  mustChangePassword: boolean;
  entities: (typeof schema.entities.$inferSelect)[];
};

/** Usuário logado (ou null). Cacheado por requisição. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, hashToken(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  const user = rows[0]?.user;
  if (!user || !user.active) return null;

  const perms = await db.select().from(schema.permissions).where(eq(schema.permissions.userId, user.id));
  const access = buildAccessMap(perms);
  const allEntities = await db.select().from(schema.entities).orderBy(asc(schema.entities.sortOrder));
  const subject = { isOwner: user.isOwner, access };
  // Só as operações em que o usuário tem algum acesso.
  const visible = allEntities.filter(
    (e) => user.isOwner || [...(access.get(e.id)?.values() ?? [])].some((g) => g.level > 0),
  );
  return {
    ...subject,
    id: user.id,
    name: user.name,
    email: user.email,
    jobTitle: user.jobTitle,
    mustChangePassword: user.mustChangePassword,
    entities: visible,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

export async function requireOwner(): Promise<CurrentUser> {
  const u = await requireUser();
  if (!u.isOwner) redirect("/");
  return u;
}

/** Lança erro se o usuário não tiver o nível exigido. Usado em toda ação do servidor. */
export function assertCan(u: CurrentUser, entityId: number, module: ModuleKey, min: number) {
  if (!can(u, entityId, module, min)) {
    throw new Error("Você não tem permissão para esta ação nesta operação.");
  }
}

export function visibleEntityIds(u: CurrentUser, module: ModuleKey, min: number = LEVEL.VIEW) {
  return entitiesWith(
    u,
    u.entities.map((e) => e.id),
    module,
    min,
  );
}
