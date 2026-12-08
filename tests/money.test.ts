import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMoney, formatBRL } from "../src/lib/money";
import { parseDate, addMonths, monthRange } from "../src/lib/dates";

test("parseMoney entende formatos brasileiros e internacionais", () => {
  assert.equal(parseMoney("1.234,56"), 123456);
  assert.equal(parseMoney("R$ 1.234,56"), 123456);
  assert.equal(parseMoney("1234,5"), 123450);
  assert.equal(parseMoney("1234.56"), 123456);
  assert.equal(parseMoney("1,234.56"), 123456);
  assert.equal(parseMoney("1.234"), 123400);
  assert.equal(parseMoney("-45,90"), -4590);
  assert.equal(parseMoney("45,90-"), -4590);
  assert.equal(parseMoney("(10,00)"), -1000);
  assert.equal(parseMoney("12.5"), 1250);
  assert.equal(parseMoney("abc"), null);
  assert.equal(parseMoney(""), null);
  assert.equal(parseMoney(19.99), 1999);
});

test("formatBRL", () => {
  assert.equal(formatBRL(123456).replace(/\s/g, " "), "R$ 1.234,56");
});

test("datas", () => {
  assert.equal(parseDate("02/12/2026"), "2026-12-02");
  assert.equal(parseDate("2/1/26"), "2026-01-02");
  assert.equal(parseDate("05/12", 2026), "2026-12-05");
  assert.equal(parseDate("20261205120000[-3:BRT]"), "2026-12-05");
  assert.equal(parseDate("32/01/2026"), null);
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.deepEqual(monthRange("2028-02"), { start: "2028-02-01", end: "2028-02-29" });
});
