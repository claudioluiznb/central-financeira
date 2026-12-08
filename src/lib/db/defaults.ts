/** Operações e categorias iniciais. Podem ser alteradas depois em Cadastros. */

type Cat = [name: string, type: "receita" | "despesa", dreGroup: string];

export const DEFAULT_ENTITIES: {
  slug: string;
  name: string;
  kind: "empresa" | "pessoal";
  color: string;
  description: string;
  categories: Cat[];
}[] = [
  {
    slug: "tedpay",
    name: "TedPay",
    kind: "empresa",
    color: "#257de0",
    description: "Maquininhas, TPV, link de pagamento e tap to pay",
    categories: [
      ["Venda de maquininhas", "receita", "receita"],
      ["Spread de TPV", "receita", "receita"],
      ["Link de pagamento", "receita", "receita"],
      ["Tap to Pay", "receita", "receita"],
      ["Outras receitas", "receita", "receita"],
      ["Impostos sobre receita", "despesa", "imposto"],
      ["Custo das maquininhas", "despesa", "custo"],
      ["Frete e chips", "despesa", "custo"],
      ["Folha e encargos", "despesa", "pessoal"],
      ["Pró-labore", "despesa", "pessoal"],
      ["Comissões de vendedores", "despesa", "pessoal"],
      ["Marketing & anúncios", "despesa", "operacional"],
      ["Ferramentas & SaaS", "despesa", "operacional"],
      ["Aluguel e escritório", "despesa", "operacional"],
      ["Contabilidade", "despesa", "operacional"],
      ["Tarifas bancárias", "despesa", "financeiro"],
      ["Outras despesas", "despesa", "operacional"],
    ],
  },
  {
    slug: "cltech",
    name: "CLTECH",
    kind: "empresa",
    color: "#f47230",
    description: "Comissões de parceiros e canal Maquininha Correta",
    categories: [
      ["Comissão PagBank", "receita", "receita"],
      ["Comissão Ton", "receita", "receita"],
      ["Comissão InfinitePay", "receita", "receita"],
      ["Comissão Mercado Pago", "receita", "receita"],
      ["Comissão outros parceiros", "receita", "receita"],
      ["Receita do canal (YouTube/publis)", "receita", "receita"],
      ["Outras receitas", "receita", "receita"],
      ["Impostos sobre receita", "despesa", "imposto"],
      ["Produção de conteúdo", "despesa", "custo"],
      ["Folha e encargos", "despesa", "pessoal"],
      ["Pró-labore", "despesa", "pessoal"],
      ["Marketing & anúncios", "despesa", "operacional"],
      ["Ferramentas & SaaS", "despesa", "operacional"],
      ["Contabilidade", "despesa", "operacional"],
      ["Tarifas bancárias", "despesa", "financeiro"],
      ["Outras despesas", "despesa", "operacional"],
    ],
  },
  {
    slug: "pessoal",
    name: "Pessoal",
    kind: "pessoal",
    color: "#00b894",
    description: "Finanças da família",
    categories: [
      ["Pró-labore", "receita", "receita"],
      ["Distribuição de lucros", "receita", "receita"],
      ["Reembolsos", "receita", "receita"],
      ["Rendimentos", "receita", "receita"],
      ["Outras receitas", "receita", "receita"],
      ["Moradia", "despesa", "operacional"],
      ["Escola / Educação", "despesa", "operacional"],
      ["Mercado", "despesa", "operacional"],
      ["Alimentação fora", "despesa", "operacional"],
      ["Saúde", "despesa", "operacional"],
      ["Transporte", "despesa", "operacional"],
      ["Assinaturas", "despesa", "operacional"],
      ["Lazer & viagens", "despesa", "operacional"],
      ["Compras", "despesa", "operacional"],
      ["Tarifas bancárias", "despesa", "financeiro"],
      ["Impostos pessoais", "despesa", "imposto"],
      ["Aporte em investimentos", "despesa", "investimento"],
      ["Outros", "despesa", "operacional"],
    ],
  },
];
