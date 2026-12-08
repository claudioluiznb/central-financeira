/**
 * Modelo de permissões: para cada operação (TedPay, CLTECH, Pessoal) e cada módulo,
 * o usuário tem um nível. O proprietário sempre tem nível máximo.
 * Este arquivo não acessa o banco: as funções puras ficam testáveis.
 */

export const MODULES = [
  { key: "painel", label: "Visão geral & saldos", maxLevel: 1 },
  { key: "lancamentos", label: "Lançamentos e contas a pagar/receber", maxLevel: 4 },
  { key: "cartoes", label: "Cartões & importação de faturas", maxLevel: 4 },
  { key: "relatorios", label: "Relatórios & DRE", maxLevel: 1 },
  { key: "cadastros", label: "Contas bancárias & categorias", maxLevel: 4 },
] as const;

export type ModuleKey = (typeof MODULES)[number]["key"];

export const LEVELS = [
  { value: 0, label: "Sem acesso", short: "Sem acesso" },
  { value: 1, label: "Visualizar", short: "Ver" },
  { value: 2, label: "Lançar", short: "Lançar" },
  { value: 3, label: "Aprovar / baixar", short: "Aprovar" },
  { value: 4, label: "Administrar", short: "Admin" },
] as const;

export const LEVEL = { NONE: 0, VIEW: 1, CREATE: 2, APPROVE: 3, ADMIN: 4 } as const;

export type Grant = { level: number; approvalLimitCents: number | null };

/** Mapa entityId → módulo → permissão. */
export type AccessMap = Map<number, Map<string, Grant>>;

export type AccessSubject = { isOwner: boolean; access: AccessMap };

export function buildAccessMap(
  rows: { entityId: number; module: string; level: number; approvalLimitCents: number | null }[],
): AccessMap {
  const map: AccessMap = new Map();
  for (const r of rows) {
    if (!map.has(r.entityId)) map.set(r.entityId, new Map());
    map.get(r.entityId)!.set(r.module, { level: r.level, approvalLimitCents: r.approvalLimitCents });
  }
  return map;
}

export function levelFor(subject: AccessSubject, entityId: number, module: ModuleKey): number {
  if (subject.isOwner) return LEVEL.ADMIN;
  return subject.access.get(entityId)?.get(module)?.level ?? LEVEL.NONE;
}

export function can(subject: AccessSubject, entityId: number, module: ModuleKey, min: number): boolean {
  return levelFor(subject, entityId, module) >= min;
}

/** Operações em que o usuário tem pelo menos `min` no módulo. */
export function entitiesWith(
  subject: AccessSubject,
  entityIds: number[],
  module: ModuleKey,
  min: number = LEVEL.VIEW,
): number[] {
  return entityIds.filter((id) => can(subject, id, module, min));
}

/**
 * Pode dar baixa (marcar como pago/recebido) neste valor?
 * - nível Administrar: qualquer valor
 * - nível Aprovar: até o limite configurado (sem limite se não configurado)
 */
export function canSettle(subject: AccessSubject, entityId: number, amountCents: number): boolean {
  if (subject.isOwner) return true;
  const grant = subject.access.get(entityId)?.get("lancamentos");
  if (!grant) return false;
  if (grant.level >= LEVEL.ADMIN) return true;
  if (grant.level < LEVEL.APPROVE) return false;
  return grant.approvalLimitCents == null || amountCents <= grant.approvalLimitCents;
}

/** Perfis prontos para agilizar o cadastro de membros. */
export const PROFILES: Record<
  string,
  { label: string; description: string; levels: Partial<Record<ModuleKey, number>>; approvalLimitCents?: number }
> = {
  socio: {
    label: "Sócio",
    description: "Acesso total às operações liberadas",
    levels: { painel: 1, lancamentos: 4, cartoes: 4, relatorios: 1, cadastros: 4 },
  },
  financeiro: {
    label: "Financeiro",
    description: "Lança, concilia e paga até R$ 5 mil",
    levels: { painel: 1, lancamentos: 3, cartoes: 2, relatorios: 1, cadastros: 1 },
    approvalLimitCents: 500_000,
  },
  operacional: {
    label: "Operacional",
    description: "Só lança despesas e receitas",
    levels: { painel: 0, lancamentos: 2, cartoes: 0, relatorios: 0, cadastros: 0 },
  },
  contador: {
    label: "Contador (leitura)",
    description: "Vê lançamentos e relatórios, não altera nada",
    levels: { painel: 1, lancamentos: 1, cartoes: 1, relatorios: 1, cadastros: 1 },
  },
};
