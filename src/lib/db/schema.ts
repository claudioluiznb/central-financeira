import {
  pgTable,
  serial,
  text,
  integer,
  bigint,
  boolean,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

/** Pessoas com acesso ao sistema. O proprietário tem acesso total. */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  isOwner: boolean("is_owner").notNull().default(false),
  active: boolean("active").notNull().default(true),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  jobTitle: text("job_title"),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 do token do cookie
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Operações: TedPay, CLTECH, Pessoal. */
export const entities = pgTable("entities", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  kind: text("kind").notNull(), // 'empresa' | 'pessoal'
  color: text("color").notNull(),
  description: text("description"),
  sortOrder: integer("sort_order").notNull().default(0),
});

/**
 * Nível de acesso de um usuário a um módulo de uma operação.
 * 0 = sem acesso, 1 = visualizar, 2 = lançar, 3 = aprovar/baixar, 4 = administrar.
 */
export const permissions = pgTable(
  "permissions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entityId: integer("entity_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    module: text("module").notNull(),
    level: integer("level").notNull().default(0),
    /** Limite (em centavos) para baixar pagamentos com nível "aprovar". null = sem limite. */
    approvalLimitCents: bigint("approval_limit_cents", { mode: "number" }),
  },
  (t) => [uniqueIndex("permissions_user_entity_module").on(t.userId, t.entityId, t.module)],
);

/** Contas bancárias, caixa, investimentos e cartões de crédito. */
export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  entityId: integer("entity_id")
    .notNull()
    .references(() => entities.id),
  name: text("name").notNull(),
  type: text("type").notNull(), // 'corrente' | 'poupanca' | 'caixa' | 'investimento' | 'cartao'
  initialBalanceCents: bigint("initial_balance_cents", { mode: "number" }).notNull().default(0),
  cardClosingDay: integer("card_closing_day"),
  cardDueDay: integer("card_due_day"),
  cardLimitCents: bigint("card_limit_cents", { mode: "number" }),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const categories = pgTable(
  "categories",
  {
    id: serial("id").primaryKey(),
    entityId: integer("entity_id")
      .notNull()
      .references(() => entities.id),
    name: text("name").notNull(),
    type: text("type").notNull(), // 'receita' | 'despesa'
    /** Agrupamento na DRE: receita, imposto, custo, pessoal, operacional, investimento... */
    dreGroup: text("dre_group").notNull().default("operacional"),
    active: boolean("active").notNull().default(true),
  },
  (t) => [uniqueIndex("categories_entity_name_type").on(t.entityId, t.name, t.type)],
);

export const cardStatements = pgTable("card_statements", {
  id: serial("id").primaryKey(),
  accountId: integer("account_id")
    .notNull()
    .references(() => accounts.id),
  referenceMonth: text("reference_month").notNull(), // 'YYYY-MM'
  dueDate: date("due_date", { mode: "string" }).notNull(),
  totalCents: bigint("total_cents", { mode: "number" }).notNull(),
  fileName: text("file_name"),
  itemCount: integer("item_count").notNull().default(0),
  importedBy: integer("imported_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Lançamentos: receitas e despesas. Sem data de pagamento = conta a pagar/receber em aberto.
 * O valor é sempre positivo; o tipo define o sinal.
 */
export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),
    entityId: integer("entity_id")
      .notNull()
      .references(() => entities.id),
    type: text("type").notNull(), // 'receita' | 'despesa'
    description: text("description").notNull(),
    counterparty: text("counterparty"),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    categoryId: integer("category_id").references(() => categories.id),
    accountId: integer("account_id").references(() => accounts.id),
    /** Competência / vencimento. */
    dueDate: date("due_date", { mode: "string" }).notNull(),
    paidDate: date("paid_date", { mode: "string" }),
    /** Data original da compra (para itens de fatura). */
    purchaseDate: date("purchase_date", { mode: "string" }),
    installment: text("installment"), // ex.: '3/10'
    cardStatementId: integer("card_statement_id").references(() => cardStatements.id, {
      onDelete: "cascade",
    }),
    /** Despesa da empresa paga com cartão/dinheiro pessoal: a empresa deve reembolsar o titular. */
    isReimbursement: boolean("is_reimbursement").notNull().default(false),
    notes: text("notes"),
    createdBy: integer("created_by").references(() => users.id),
    paidBy: integer("paid_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("transactions_entity_due").on(t.entityId, t.dueDate),
    index("transactions_open").on(t.entityId, t.paidDate),
  ],
);

/** Regras aprendidas para classificar itens de fatura: "texto contém X" → operação + categoria. */
export const importRules = pgTable(
  "import_rules",
  {
    id: serial("id").primaryKey(),
    pattern: text("pattern").notNull(),
    entityId: integer("entity_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
    hits: integer("hits").notNull().default(0),
    createdBy: integer("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("import_rules_pattern").on(t.pattern)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    entityId: integer("entity_id").references(() => entities.id),
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_created").on(t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type Entity = typeof entities.$inferSelect;
export type Account = typeof accounts.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
