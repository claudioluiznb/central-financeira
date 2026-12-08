# Central Financeira

Sistema financeiro único para **TedPay**, **CLTECH** e **finanças pessoais**: cada operação fica separada, mas tudo é gerido num lugar só, com acesso controlado por pessoa.

## O que tem na versão 1

| Área | O que faz |
|---|---|
| **Visão geral** | Caixa, receita, resultado e margem por operação; gráfico de 6 meses; vencimentos dos próximos 15 dias. Seletor lateral: Consolidado, TedPay, CLTECH ou Pessoal. |
| **Lançamentos** | Receitas e despesas com categoria, conta, fornecedor/cliente, vencimento e baixa. Repetição mensal (ex.: aluguel 12x). Filtros, busca e exportação CSV (abre no Excel). |
| **Pagar & receber** | Contas em aberto separadas em vencidas, próximos 7 dias e mais adiante. Baixa com escolha da conta. Faturas de cartão aparecem como uma linha só. |
| **Cartões de crédito** | Importa fatura em **CSV ou OFX**. O sistema sugere operação e categoria de cada compra, detecta parcelas, estornos e o pagamento da fatura anterior. **Aprende** com cada correção. Compras de uma empresa no cartão pessoal viram **reembolso** devido pela empresa. Bloqueia importar a mesma fatura duas vezes. |
| **DRE & Relatórios** | DRE por operação em 3, 6 ou 12 meses: receita bruta, impostos, custos, lucro bruto, pessoal, despesas operacionais e financeiras, resultado. Aportes em investimento ficam fora do resultado. |
| **Contas & categorias** | Contas bancárias, caixa, investimentos e cartões (fechamento, vencimento, limite). Plano de categorias por operação, já com as categorias da TedPay, CLTECH e Pessoal. |
| **Equipe & permissões** | Login próprio por pessoa, senha provisória com troca obrigatória no primeiro acesso. Permissão **por operação e por módulo**: Sem acesso, Visualizar, Lançar, Aprovar (com limite em R$) ou Administrar. Perfis prontos (Sócio, Financeiro, Operacional, Contador). Histórico de ações permanente. |

As permissões são verificadas **no servidor** em toda tela e toda ação: quem não tem acesso ao Pessoal não vê o Pessoal no menu, nos totais, nos relatórios nem na exportação.

## Tecnologia

- Next.js 15 (React 19) + TypeScript + Tailwind CSS
- PostgreSQL (funciona com Supabase, Neon ou qualquer Postgres) via Drizzle ORM
- Senhas com bcrypt; sessões em cookie `httpOnly` guardadas no banco
- Valores em centavos (inteiros): sem erro de arredondamento

## Rodar no computador

Requisitos: Node.js 20+ e um PostgreSQL.

```bash
npm install
cp .env.example .env   # edite DATABASE_URL e os dados do proprietário
npm run db:migrate     # cria as tabelas
npm run db:seed        # cria operações, categorias e o seu usuário
npm run dev            # http://localhost:3000
```

Para testar com dados **fictícios** (nunca em produção): `npm run db:demo`.
Ele cria contas, 6 meses de lançamentos e a usuária de exemplo `ana@exemplo.com.br` / `senha-ana-123` (financeiro, só TedPay e CLTECH).

Testes automáticos: `npm test`.

## Colocar no ar (sugestão: Vercel + Supabase)

1. **Banco:** crie um projeto no Supabase. Em *Project Settings → Database*, copie a *connection string* do **pooler (Transaction, porta 6543)**.
2. **Código:** suba este repositório para o GitHub (privado).
3. **Vercel:** importe o repositório e configure a variável `DATABASE_URL` com a string do passo 1.
4. **Tabelas e usuário:** no seu computador, com o `.env` apontando para o banco do Supabase, rode `npm run db:migrate` e `npm run db:seed`.
5. Acesse o endereço gerado pela Vercel e entre com o e-mail e a senha definidos no `.env`. **Troque a senha** em *Minha conta*.

Custo inicial: os planos gratuitos da Vercel e do Supabase atendem bem o começo.

## Como importar uma fatura

1. Cadastre o cartão em *Contas & categorias* (tipo *Cartão de crédito*, com o dia de vencimento).
2. No app ou site do banco, exporte a fatura em **CSV** ou **OFX**.
3. Em *Cartões de crédito → Importar fatura*, escolha o cartão e envie o arquivo.
4. Revise os itens marcados com ⚠. Corrija a operação ou a categoria quando precisar.
5. Confirme. As correções viram regras e a próxima fatura chega mais classificada.

Exemplo para testar: `exemplos/fatura-exemplo.csv`.

## Próximas fases

- **Fase 2 (IA):** leitura de fatura em PDF, classificação por IA dos itens sem regra, assistente de perguntas ("quanto gastei com ferramentas na CLTECH este ano?"), relatórios rápidos e alertas.
- **Fase 3 (negócio):** estoque de maquininhas, TPV e spread por cliente (importando o relatório da adquirente), comissões esperadas × recebidas por parceiro na CLTECH, conciliação bancária por OFX.
- **Fase 4 (integrações):** Open Finance para extratos automáticos, integrações com adquirentes e lançamento por WhatsApp.
- Segurança extra: login em 2 etapas e restrição de horário.

## Estrutura

```
src/app/(app)/        telas (painel, lançamentos, contas, cartões, relatórios, cadastros, equipe)
src/app/actions/      ações do servidor (todas checam permissão)
src/lib/permissions.ts  regras de acesso (funções puras, testadas)
src/lib/import/       leitura de CSV/OFX e classificação de faturas
src/lib/db/           esquema do banco e categorias padrão
drizzle/              migrações SQL
scripts/              migrate, seed e dados de demonstração
tests/                testes automáticos
```
