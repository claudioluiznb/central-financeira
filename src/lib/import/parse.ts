/**
 * Leitura de faturas de cartão em CSV e OFX (formatos exportados pelos bancos).
 * Funções puras, usadas no navegador para a tela de revisão e testadas em tests/.
 */
import Papa from "papaparse";
import { parseMoney } from "../money";
import { parseDate } from "../dates";

export type ParsedItem = {
  date: string; // ISO
  description: string;
  amountCents: number; // positivo = compra; negativo = crédito/estorno/pagamento
  installment: string | null; // '3/10'
  kind: "compra" | "credito" | "pagamento";
};

export type ParseResult = { items: ParsedItem[]; warnings: string[]; format: "csv" | "ofx" };

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Extrai "3/10" de descrições como "LOJA X PARC 03/10" ou "LOJA X 3/10". */
export function extractInstallment(desc: string): { description: string; installment: string | null } {
  const m = desc.match(/\s*(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\s*$/i);
  if (m) {
    const n = Number(m[1]);
    const total = Number(m[2]);
    if (n >= 1 && total >= 2 && n <= total && total <= 48) {
      return { description: desc.slice(0, m.index).trim(), installment: `${n}/${total}` };
    }
  }
  return { description: desc.trim(), installment: null };
}

const PAYMENT_RE = /pagamento|pgto|pagto|payment|credito de pagamento|pag fatura/i;

/**
 * Normaliza o sinal: em cada banco as compras vêm com um sinal diferente.
 * Assume que o sinal mais frequente é o das compras.
 */
function finalize(raw: { date: string; description: string; amountCents: number; installment: string | null }[]) {
  const pos = raw.filter((r) => r.amountCents > 0).length;
  const neg = raw.filter((r) => r.amountCents < 0).length;
  const purchaseSign = pos >= neg ? 1 : -1;
  return raw
    .filter((r) => r.amountCents !== 0)
    .map<ParsedItem>((r) => {
      const amountCents = r.amountCents * purchaseSign;
      let kind: ParsedItem["kind"] = "compra";
      if (amountCents < 0) kind = PAYMENT_RE.test(r.description) ? "pagamento" : "credito";
      return { ...r, amountCents, kind };
    });
}

const DATE_KEYS = ["data", "date", "dt", "data lancamento", "data da compra", "data de compra"];
const DESC_KEYS = ["descricao", "description", "title", "titulo", "lancamento", "historico", "estabelecimento", "memo", "detalhe"];
const AMOUNT_KEYS = ["valor", "amount", "value", "valor (r$)", "valor em r$", "valor r$", "quantia"];
const INSTALLMENT_KEYS = ["parcela", "parcelas", "installment"];

function findColumn(headers: string[], keys: string[]): number {
  const h = headers.map(norm);
  for (const k of keys) {
    const i = h.indexOf(k);
    if (i > -1) return i;
  }
  for (const k of keys) {
    const i = h.findIndex((x) => x.startsWith(k) || x.includes(k));
    if (i > -1) return i;
  }
  return -1;
}

export function parseCSV(text: string, fallbackYear = new Date().getFullYear()): ParseResult {
  const warnings: string[] = [];
  const parsed = Papa.parse<string[]>(text.replace(/^﻿/, ""), { skipEmptyLines: true, delimiter: "" });
  const rows = parsed.data.filter((r) => r.some((c) => String(c).trim() !== ""));
  if (rows.length < 2) return { items: [], warnings: ["O arquivo não tem lançamentos."], format: "csv" };

  // Procura a linha de cabeçalho nas primeiras linhas (alguns bancos colocam um título antes).
  let headerIdx = -1;
  let cols = { date: -1, desc: -1, amount: -1, inst: -1 };
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const h = rows[i].map(String);
    const c = {
      date: findColumn(h, DATE_KEYS),
      desc: findColumn(h, DESC_KEYS),
      amount: findColumn(h, AMOUNT_KEYS),
      inst: findColumn(h, INSTALLMENT_KEYS),
    };
    if (c.date > -1 && c.desc > -1 && c.amount > -1) {
      headerIdx = i;
      cols = c;
      break;
    }
  }
  if (headerIdx === -1) {
    return {
      items: [],
      warnings: ["Não encontrei as colunas de data, descrição e valor. Confira se o CSV tem cabeçalho."],
      format: "csv",
    };
  }

  const raw: { date: string; description: string; amountCents: number; installment: string | null }[] = [];
  rows.slice(headerIdx + 1).forEach((r, i) => {
    const date = parseDate(String(r[cols.date] ?? ""), fallbackYear);
    const amount = parseMoney(String(r[cols.amount] ?? ""));
    const descRaw = String(r[cols.desc] ?? "").trim();
    if (!date || amount == null || !descRaw) {
      warnings.push(`Linha ${headerIdx + i + 2} ignorada (dados incompletos).`);
      return;
    }
    let { description, installment } = extractInstallment(descRaw);
    if (cols.inst > -1 && r[cols.inst]) {
      const m = String(r[cols.inst]).match(/(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/);
      if (m) installment = `${Number(m[1])}/${Number(m[2])}`;
    }
    raw.push({ date, description, amountCents: amount, installment });
  });
  return { items: finalize(raw), warnings, format: "csv" };
}

function ofxTag(block: string, tag: string): string | null {
  // OFX 1.x (SGML, sem fechamento) e 2.x (XML).
  const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, "i"));
  return m ? m[1].trim() : null;
}

export function parseOFX(text: string): ParseResult {
  const warnings: string[] = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  if (blocks.length === 0) return { items: [], warnings: ["Nenhuma transação encontrada no OFX."], format: "ofx" };
  const raw: { date: string; description: string; amountCents: number; installment: string | null }[] = [];
  blocks.forEach((b, i) => {
    const block = b.split(/<\/STMTTRN>/i)[0];
    const date = parseDate(ofxTag(block, "DTPOSTED") ?? "");
    const amount = parseMoney((ofxTag(block, "TRNAMT") ?? "").replace(",", "."));
    const descRaw = [ofxTag(block, "MEMO"), ofxTag(block, "NAME")].filter(Boolean)[0] ?? "";
    if (!date || amount == null || !descRaw) {
      warnings.push(`Transação ${i + 1} ignorada (dados incompletos).`);
      return;
    }
    const { description, installment } = extractInstallment(descRaw);
    raw.push({ date, description, amountCents: amount, installment });
  });
  return { items: finalize(raw), warnings, format: "ofx" };
}

export function parseStatementFile(fileName: string, text: string, fallbackYear?: number): ParseResult {
  if (/\.ofx$/i.test(fileName) || /<OFX>/i.test(text)) return parseOFX(text);
  return parseCSV(text, fallbackYear);
}
