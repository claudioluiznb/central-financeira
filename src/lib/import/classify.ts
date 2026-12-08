/**
 * Sugere operação e categoria para cada item de fatura.
 * 1) Regras aprendidas (o que você corrigiu antes) — maior confiança.
 * 2) Dicionário de palavras-chave para despesas comuns.
 * Sem regra: fica para revisão.
 */

export type RuleLite = { pattern: string; entityId: number; categoryId: number | null };
export type CategoryLite = { id: number; entityId: number; name: string; type: string };
export type EntityLite = { id: number; slug: string; kind: string };

export type Suggestion = {
  entityId: number | null;
  categoryId: number | null;
  confidence: number; // 0..1
  source: "regra" | "palavra-chave" | "nenhuma";
  /** Nome da categoria sugerida, para reaplicar quando o usuário troca a operação. */
  categoryName?: string;
};

export function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Chave estável do estabelecimento: até 3 palavras sem números. "PAO DE ACUCAR 1234" → "PAO DE ACUCAR". */
export function merchantKey(description: string): string {
  const words = normalizeText(description)
    .split(" ")
    .filter((w) => w.length > 1 && !/\d/.test(w));
  return words.slice(0, 3).join(" ");
}

type Hint = { re: RegExp; category: string; scope: "pessoal" | "empresa" };

const HINTS: Hint[] = [
  { re: /FACEBK|FACEBOOK|META ADS|GOOGLE ADS|GOOGLEADS|TIKTOK ADS|LINKEDIN ADS/, category: "Marketing & anúncios", scope: "empresa" },
  { re: /WORKSPACE|GSUITE|MICROSOFT|CANVA|NOTION|ADOBE|OPENAI|CHATGPT|ANTHROPIC|CLAUDE AI|ZOOM|HOSTINGER|REGISTRO BR|AWS|AMAZON WEB|VERCEL|FIGMA|RD STATION|MAILCHIMP|HOTMART|DROPBOX|SLACK|TRELLO|CAPCUT|VIMEO/, category: "Ferramentas & SaaS", scope: "empresa" },
  { re: /SUPERMERC|MERCADO(?! LIVRE| PAGO)|PAO DE ACUCAR|CARREFOUR|ASSAI|ATACAD|EXTRA HIPER|SAMS CLUB|HORTIFRUTI|SACOLAO|ZAFFARI|GUANABARA/, category: "Mercado", scope: "pessoal" },
  { re: /IFOOD|RESTAUR|LANCHONETE|PADARIA|BURGER|PIZZ|MC DONALDS|MCDONALDS|OUTBACK|CAFE|STARBUCKS|RAPPI|BAR /, category: "Alimentação fora", scope: "pessoal" },
  { re: /POSTO|SHELL|IPIRANGA|PETROBRAS|BR MANIA|COMBUST|UBER|99 ?APP|99 ?POP|CABIFY|ESTAPAR|SEM PARAR|CONECTCAR|VELOE|PEDAGIO|ESTACIONAMENTO/, category: "Transporte", scope: "pessoal" },
  { re: /DROGASIL|DROGARIA|FARMACIA|RAIA|PACHECO|PAGUE MENOS|HOSPITAL|CLINICA|LABORAT|UNIMED|AMIL|ODONTO/, category: "Saúde", scope: "pessoal" },
  { re: /NETFLIX|SPOTIFY|DISNEY|HBO|MAX COM|PRIME VIDEO|AMAZON PRIME|YOUTUBE ?PREMIUM|APPLE COM|DEEZER|GLOBOPLAY|PARAMOUNT|ICLOUD/, category: "Assinaturas", scope: "pessoal" },
  { re: /ESCOLA|COLEGIO|MATERIAL ESCOLAR|LIVRARIA|CURSO|FACULDADE|UNIVERSIDADE/, category: "Escola / Educação", scope: "pessoal" },
  { re: /^IOF|ANUIDADE|JUROS|TARIFA|ENCARGOS|MULTA/, category: "Tarifas bancárias", scope: "pessoal" },
  { re: /AMAZON|MERCADO ?LIVRE|MERCADOLIVRE|MAGALU|MAGAZINE|SHOPEE|ALIEXPRESS|SHEIN|AMERICANAS|CASAS BAHIA/, category: "Compras", scope: "pessoal" },
  { re: /CINEMA|INGRESSO|HOTEL|AIRBNB|BOOKING|LATAM|GOL LINHAS|AZUL LINHAS|DECOLAR|SYMPLA/, category: "Lazer & viagens", scope: "pessoal" },
];

export function suggest(
  description: string,
  rules: RuleLite[],
  categories: CategoryLite[],
  entities: EntityLite[],
  cardEntityId: number,
): Suggestion {
  const text = normalizeText(description);

  // 1) Regra aprendida: a mais específica (padrão mais longo) vence.
  const matches = rules.filter((r) => r.pattern && text.includes(r.pattern));
  if (matches.length) {
    const best = matches.sort((a, b) => b.pattern.length - a.pattern.length)[0];
    return { entityId: best.entityId, categoryId: best.categoryId, confidence: 0.96, source: "regra" };
  }

  // 2) Palavras-chave.
  const hint = HINTS.find((h) => h.re.test(text));
  if (hint) {
    const findCat = (entityId: number) =>
      categories.find((c) => c.entityId === entityId && c.type === "despesa" && c.name === hint.category)?.id ?? null;
    if (hint.scope === "pessoal") {
      const pessoal = entities.find((e) => e.kind === "pessoal");
      const target = pessoal?.id ?? cardEntityId;
      return { entityId: target, categoryId: findCat(target), confidence: 0.82, source: "palavra-chave", categoryName: hint.category };
    }
    // Despesa típica de empresa: não dá para saber qual empresa sem regra → revisar.
    const card = entities.find((e) => e.id === cardEntityId);
    if (card?.kind === "empresa") {
      return { entityId: cardEntityId, categoryId: findCat(cardEntityId), confidence: 0.75, source: "palavra-chave", categoryName: hint.category };
    }
    return { entityId: null, categoryId: null, confidence: 0.5, source: "palavra-chave", categoryName: hint.category };
  }

  return { entityId: cardEntityId, categoryId: null, confidence: 0.3, source: "nenhuma" };
}

export const REVIEW_THRESHOLD = 0.8;
