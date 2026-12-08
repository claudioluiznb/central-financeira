import "server-only";
import { db, schema } from "./db";

export async function audit(
  userId: number | null,
  action: string,
  summary: string,
  entityId?: number | null,
  details?: unknown,
) {
  await db.insert(schema.auditLog).values({
    userId,
    action,
    summary,
    entityId: entityId ?? null,
    details: details ?? null,
  });
}
