"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { OP_COOKIE } from "@/lib/selection";

export async function selectOperation(slug: string) {
  (await cookies()).set(OP_COOKIE, /^[a-z0-9-]+$/.test(slug) ? slug : "all", {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
}
