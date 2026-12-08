import "server-only";
import { cookies } from "next/headers";
import type { CurrentUser } from "./auth";
import { visibleEntityIds } from "./auth";
import type { ModuleKey } from "./permissions";

export const OP_COOKIE = "cf_op";

/** Operação escolhida no seletor lateral ('all' = consolidado). */
export async function selectedSlug(): Promise<string> {
  return (await cookies()).get(OP_COOKIE)?.value ?? "all";
}

/** Operações exibidas na página: a escolhida (se tiver acesso) ou todas as permitidas. */
export async function scopeEntityIds(user: CurrentUser, module: ModuleKey): Promise<number[]> {
  const allowed = visibleEntityIds(user, module);
  const slug = await selectedSlug();
  if (slug === "all") return allowed;
  const e = user.entities.find((x) => x.slug === slug);
  return e && allowed.includes(e.id) ? [e.id] : allowed;
}
