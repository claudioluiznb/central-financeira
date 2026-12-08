/**
 * Dados FICTÍCIOS para demonstração e testes. Não rode no banco de produção.
 * Cria contas, 6 meses de lançamentos e uma integrante de exemplo (Ana, financeiro).
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { connect } from "../src/lib/db/connect";
import { eq } from "drizzle-orm";
import * as schema from "../src/lib/db/schema";

if (process.env.NODE_ENV === "production") throw new Error("Não use dados de demonstração em produção.");
// Usa o mês atual como último mês dos dados, para o painel já abrir com números.
const now = new Date();
const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const { db, close } = await connect(1);
const client = { end: close };

if ((await db.select({ id: schema.accounts.id }).from(schema.accounts).limit(1)).length) {
  console.log("Já existem contas cadastradas: dados de demonstração não foram adicionados.");
  await close();
  process.exit(0);
}
const ents = await db.select().from(schema.entities);
const E = Object.fromEntries(ents.map((e) => [e.slug, e]));
const cats = await db.select().from(schema.categories);
const cat = (slug: string, name: string) => cats.find((c) => c.entityId === E[slug].id && c.name === name)!.id;
const [owner] = await db.select().from(schema.users).where(eq(schema.users.isOwner, true));

const acc = async (slug: string, name: string, type: string, initial = 0, extra: Partial<typeof schema.accounts.$inferInsert> = {}) =>
  (await db.insert(schema.accounts).values({ entityId: E[slug].id, name, type, initialBalanceCents: initial, ...extra }).returning())[0].id;

const tedBank = await acc("tedpay", "Banco A · PJ TedPay", "corrente", 120_000_00);
const cltBank = await acc("cltech", "Banco B · PJ CLTECH", "corrente", 60_000_00);
const pesBank = await acc("pessoal", "Banco C · conta pessoal", "corrente", 25_000_00);
await acc("pessoal", "Investimentos (CDB + Tesouro)", "investimento", 318_600_00);
await acc("pessoal", "Cartão Black final 4821", "cartao", 0, { cardClosingDay: 5, cardDueDay: 15, cardLimitCents: 30_000_00 });

const months = Array.from({ length: 6 }, (_, i) => ym(new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)));
const today = `${ym(now)}-${String(now.getDate()).padStart(2, "0")}`;
const rows: (typeof schema.transactions.$inferInsert)[] = [];
const add = (slug: string, type: "receita" | "despesa", categoryName: string, description: string, cents: number, month: string, day: number, account: number, counterparty?: string) => {
  const due = `${month}-${String(day).padStart(2, "0")}`;
  rows.push({
    entityId: E[slug].id, type, description, amountCents: Math.round(cents), categoryId: cat(slug, categoryName),
    accountId: account, dueDate: due, paidDate: due < today ? due : null, counterparty, createdBy: owner.id,
  });
};

months.forEach((m, i) => {
  const g = 1 + i * 0.06; // crescimento
  // TedPay
  const units = Math.round(160 * g);
  add("tedpay", "receita", "Venda de maquininhas", `Venda de ${units} maquininhas`, units * 300_00, m, 28, tedBank);
  add("tedpay", "receita", "Spread de TPV", "Repasse spread TPV (adquirente)", 30_100_00 * g, m, 5, tedBank, "Adquirente");
  add("tedpay", "receita", "Link de pagamento", "Receita link de pagamento", 2_600_00 * g * g, m, 10, tedBank);
  add("tedpay", "receita", "Tap to Pay", "Receita Tap to Pay", 600_00 * (1 + i * 0.5), m, 10, tedBank);
  add("tedpay", "despesa", "Custo das maquininhas", `Compra de ${units} maquininhas`, units * 200_00, m, 12, tedBank, "Fornecedor de terminais");
  add("tedpay", "despesa", "Impostos sobre receita", "DAS Simples Nacional", 7_000_00 * g, m, 20, tedBank, "Receita Federal");
  add("tedpay", "despesa", "Folha e encargos", "Folha de pagamento", 22_500_00, m, 5, tedBank);
  add("tedpay", "despesa", "Marketing & anúncios", "Anúncios Meta/Google", 5_200_00 * g, m, 15, tedBank);
  add("tedpay", "despesa", "Ferramentas & SaaS", "Sistemas e ferramentas", 3_400_00, m, 8, tedBank);
  add("tedpay", "despesa", "Frete e chips", "Fretes e chips de dados", 1_700_00 * g, m, 18, tedBank);
  // CLTECH
  add("cltech", "receita", "Comissão PagBank", "Comissão PagBank", 11_200_00 * g, m, 15, cltBank, "PagBank");
  add("cltech", "receita", "Comissão Ton", "Comissão Ton", 8_600_00 * g, m, 12, cltBank, "Ton");
  add("cltech", "receita", "Comissão InfinitePay", "Comissão InfinitePay", 7_300_00 * g, m, 18, cltBank, "InfinitePay");
  add("cltech", "receita", "Comissão Mercado Pago", "Comissão Mercado Pago", 5_700_00 * g, m, 22, cltBank, "Mercado Pago");
  add("cltech", "receita", "Receita do canal (YouTube/publis)", "Canal Maquininha Correta", 4_100_00 * (i % 2 ? 1.2 : 0.9), m, 25, cltBank);
  add("cltech", "despesa", "Impostos sobre receita", "DAS Simples Nacional", 4_000_00 * g, m, 20, cltBank, "Receita Federal");
  add("cltech", "despesa", "Folha e encargos", "Folha de pagamento", 16_800_00, m, 5, cltBank);
  add("cltech", "despesa", "Produção de conteúdo", "Edição de vídeos", 4_400_00, m, 10, cltBank);
  add("cltech", "despesa", "Marketing & anúncios", "Anúncios", 5_000_00 * g, m, 15, cltBank);
  add("cltech", "despesa", "Ferramentas & SaaS", "Ferramentas", 2_600_00, m, 8, cltBank);
  // Pessoal
  add("pessoal", "receita", "Pró-labore", "Pró-labore TedPay", 15_000_00, m, 5, pesBank);
  add("pessoal", "receita", "Distribuição de lucros", "Distribuição de lucros", 15_000_00, m, 10, pesBank);
  add("pessoal", "despesa", "Moradia", "Aluguel + condomínio", 6_500_00, m, 10, pesBank);
  add("pessoal", "despesa", "Escola / Educação", "Mensalidade escolar", 1_850_00, m, 15, pesBank, "Escola");
  add("pessoal", "despesa", "Mercado", "Supermercado do mês", 2_800_00 * (1 + (i % 3) * 0.05), m, 20, pesBank);
  add("pessoal", "despesa", "Saúde", "Plano de saúde", 1_900_00, m, 10, pesBank);
  if (i < 5) add("pessoal", "despesa", "Outros", "Fatura do cartão (resumo)", 9_400_00 + i * 380_00 + (i % 2) * 3_500_00, m, 15, pesBank);
  add("pessoal", "despesa", "Aporte em investimentos", "Aporte mensal", 3_800_00, m, 25, pesBank);
});
await db.insert(schema.transactions).values(rows);

// Integrante de exemplo
const [ana] = await db
  .insert(schema.users)
  .values({ name: "Ana Paula", email: "ana@exemplo.com.br", jobTitle: "Financeiro", passwordHash: await bcrypt.hash("senha-ana-123", 11) })
  .onConflictDoNothing()
  .returning();
if (ana) {
  const levels = { painel: 1, lancamentos: 3, cartoes: 2, relatorios: 1, cadastros: 1 } as const;
  await db.insert(schema.permissions).values(
    ["tedpay", "cltech"].flatMap((slug) =>
      Object.entries(levels).map(([module, level]) => ({
        userId: ana.id, entityId: E[slug].id, module, level,
        approvalLimitCents: module === "lancamentos" ? 5_000_00 : null,
      })),
    ),
  );
}
await client.end();
console.log(`Demonstração criada: ${rows.length} lançamentos fictícios.`);
