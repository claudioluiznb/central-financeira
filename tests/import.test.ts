import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCSV, parseOFX, extractInstallment } from "../src/lib/import/parse";
import { suggest, merchantKey, normalizeText } from "../src/lib/import/classify";

test("CSV estilo Nubank (compras positivas, pagamento negativo)", () => {
  const csv = "date,title,amount\n2026-12-02,Pao de Acucar 1234,412.80\n2026-12-05,Amazon Marketplace - Parcela 3/10,124.90\n2026-12-06,Pagamento recebido,-8000.00\n2026-12-07,Estorno Loja X,-50.00\n";
  const r = parseCSV(csv);
  assert.equal(r.items.length, 4);
  assert.equal(r.items[0].amountCents, 41280);
  assert.equal(r.items[0].kind, "compra");
  assert.equal(r.items[1].installment, "3/10");
  assert.equal(r.items[1].description, "Amazon Marketplace -");
  assert.equal(r.items[2].kind, "pagamento");
  assert.equal(r.items[3].kind, "credito");
  assert.equal(r.items[3].amountCents, -5000);
});

test("CSV com ponto e vírgula, título antes do cabeçalho e compras negativas", () => {
  const csv = "Fatura Cartão Black\n\nData;Lançamento;Valor (R$)\n02/12/2026;FACEBK *ADS;-1.050,00\n03/12/2026;GOOGLE *WORKSPACE;-287,40\n04/12/2026;PAGAMENTO EFETUADO;9.000,00\n";
  const r = parseCSV(csv);
  assert.equal(r.items.length, 3);
  assert.equal(r.items[0].amountCents, 105000);
  assert.equal(r.items[1].date, "2026-12-03");
  assert.equal(r.items[2].kind, "pagamento");
});

test("CSV sem colunas reconhecíveis gera aviso", () => {
  const r = parseCSV("a;b;c\n1;2;3\n");
  assert.equal(r.items.length, 0);
  assert.ok(r.warnings[0].includes("colunas"));
});

test("OFX de cartão (SGML)", () => {
  const ofx = `OFXHEADER:100\n<OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261209120000[-3:BRT]<TRNAMT>-318.50<FITID>1<MEMO>POSTO SHELL AV BRASIL
</STMTTRN><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261211<TRNAMT>-54.90<FITID>2<MEMO>CANVA* PRO 02/12
</STMTTRN><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261212<TRNAMT>7000.00<FITID>3<MEMO>PAGAMENTO RECEBIDO
</STMTTRN></BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`;
  const r = parseOFX(ofx);
  assert.equal(r.items.length, 3);
  assert.equal(r.items[0].date, "2026-12-09");
  assert.equal(r.items[0].amountCents, 31850);
  assert.equal(r.items[1].installment, "2/12");
  assert.equal(r.items[2].kind, "pagamento");
});

test("extractInstallment não confunde datas e números soltos", () => {
  assert.deepEqual(extractInstallment("LOJA PARC 03/10"), { description: "LOJA", installment: "3/10" });
  assert.equal(extractInstallment("LOJA 12/01").installment, null); // 12 > 1: não é parcela
  assert.equal(extractInstallment("RESTAURANTE 99").installment, null);
});

const entities = [
  { id: 1, slug: "tedpay", kind: "empresa" },
  { id: 2, slug: "cltech", kind: "empresa" },
  { id: 3, slug: "pessoal", kind: "pessoal" },
];
const categories = [
  { id: 10, entityId: 3, name: "Mercado", type: "despesa" },
  { id: 11, entityId: 2, name: "Marketing & anúncios", type: "despesa" },
  { id: 12, entityId: 1, name: "Ferramentas & SaaS", type: "despesa" },
];

test("merchantKey e normalizeText", () => {
  assert.equal(normalizeText("Pão de Açúcar 1234"), "PAO DE ACUCAR 1234");
  assert.equal(merchantKey("PAO DE ACUCAR 1234"), "PAO DE ACUCAR");
  assert.equal(merchantKey("FACEBK *ADS 8823"), "FACEBK ADS");
});

test("sugestão: regra aprendida tem prioridade e o padrão mais longo vence", () => {
  const rules = [
    { pattern: "FACEBK", entityId: 1, categoryId: null },
    { pattern: "FACEBK ADS", entityId: 2, categoryId: 11 },
  ];
  const s = suggest("FACEBK *ADS", rules, categories, entities, 3);
  assert.deepEqual([s.entityId, s.categoryId, s.source], [2, 11, "regra"]);
});

test("sugestão: palavra-chave pessoal vai para Pessoal com categoria", () => {
  const s = suggest("SUPERMERCADO BOM DIA", [], categories, entities, 3);
  assert.deepEqual([s.entityId, s.categoryId], [3, 10]);
  assert.ok(s.confidence >= 0.8);
});

test("sugestão: despesa típica de empresa em cartão pessoal pede revisão", () => {
  const s = suggest("CANVA* PRO", [], categories, entities, 3);
  assert.equal(s.entityId, null);
  assert.equal(s.categoryName, "Ferramentas & SaaS");
  assert.ok(s.confidence < 0.8);
});

test("sugestão: 'Mercado Livre' não é confundido com mercado", () => {
  const s = suggest("MERCADO LIVRE*LOJA", [], categories, entities, 3);
  assert.equal(s.categoryName, "Compras");
});
