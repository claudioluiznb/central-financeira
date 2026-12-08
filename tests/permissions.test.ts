import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAccessMap, can, canSettle, entitiesWith, levelFor, LEVEL } from "../src/lib/permissions";

const access = buildAccessMap([
  { entityId: 1, module: "lancamentos", level: 3, approvalLimitCents: 500_000 },
  { entityId: 1, module: "painel", level: 1, approvalLimitCents: null },
  { entityId: 2, module: "lancamentos", level: 2, approvalLimitCents: null },
  { entityId: 2, module: "relatorios", level: 1, approvalLimitCents: null },
]);
const member = { isOwner: false, access };
const owner = { isOwner: true, access: buildAccessMap([]) };

test("proprietário pode tudo", () => {
  assert.equal(levelFor(owner, 3, "lancamentos"), LEVEL.ADMIN);
  assert.ok(canSettle(owner, 3, 10_000_000_00));
});

test("membro só acessa o que foi liberado", () => {
  assert.ok(can(member, 1, "painel", LEVEL.VIEW));
  assert.ok(!can(member, 2, "painel", LEVEL.VIEW));
  assert.ok(!can(member, 3, "lancamentos", LEVEL.VIEW)); // Pessoal: nada
  assert.deepEqual(entitiesWith(member, [1, 2, 3], "lancamentos", LEVEL.CREATE), [1, 2]);
  assert.deepEqual(entitiesWith(member, [1, 2, 3], "painel"), [1]);
});

test("limite de aprovação", () => {
  assert.ok(canSettle(member, 1, 500_000));
  assert.ok(!canSettle(member, 1, 500_001));
  assert.ok(!canSettle(member, 2, 100)); // só lança, não baixa
  assert.ok(!canSettle(member, 3, 100));
});
