import type { Options } from "postgres";

/**
 * Opções de conexão comuns ao app e aos scripts.
 * - `prepare: false`: compatível com poolers (Supabase/Neon em modo transação).
 * - SSL obrigatório fora do computador local (Supabase exige conexão criptografada).
 */
export function pgOptions(url: string, max = 10): Options<Record<string, never>> {
  const local = /@(localhost|127\.0\.0\.1)(:|\/)/.test(url);
  return { max, prepare: false, ssl: local ? false : "require" };
}
