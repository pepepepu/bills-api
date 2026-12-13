# Bills API

API do **Bills**, o app que organiza as finanças da casa: entradas, contas, dívidas, compras e o rateio entre moradores. O front-end está em [`bills-web`](../bills-web).

## O que ela faz

- Cadastro e login de moradores com JWT. No cadastro, a pessoa cria uma casa nova ou entra numa existente pelo código da casa.
- CRUD de **entradas** (salário, extra, vale), **contas**, **dívidas** e **compras**, sempre filtrados por mês (`billingMonth` / `targetMonth`, no formato `AAAA-MM`).
- **Fechamento do mês** (`/settlement`): calcula quanto cada morador deveria pagar das contas compartilhadas e quanto realmente pagou.

### Como o rateio funciona

1. A renda de cada morador no mês é a **renda fixa** do cadastro mais as **entradas do tipo `extra`** daquele mês.
2. A fatia de cada um é `renda da pessoa / renda total da casa`.
3. Essa fatia é aplicada ao total das **contas compartilhadas** (contas "só minha" ficam de fora).
4. Do valor esperado se descontam os pagamentos que a pessoa fez direto e se somam as dívidas individuais.
5. O resultado define o status: `DEBTOR` (deve à casa), `CREDITOR` (a receber) ou `SETTLED` (em dia).

A lógica está em [`src/utils/calculateProportions.ts`](src/utils/calculateProportions.ts).

## Stack

Node.js, Express 5, TypeScript, Prisma (PostgreSQL), Zod, JWT, bcrypt e Swagger.

## Rodando localmente

Requisitos: Node.js 20+ e um PostgreSQL.

```bash
npm install
npx prisma migrate deploy
npm run dev
```

### Migrations

As migrations ficam em `prisma/migrations`. A `0_init` é o banco como ele era quando era criado com `db push`.

- **Banco novo:** `npx prisma migrate deploy` aplica tudo.
- **Banco que já existia (criado com `db push`):** marque a inicial como aplicada e depois rode as novas:

```bash
npx prisma migrate resolve --applied 0_init
npx prisma migrate deploy
```

### Variáveis de ambiente (`.env`)

```env
PORT=3333
DATABASE_URL=postgresql://user:senha@localhost:5432/bills
DIRECT_URL=postgresql://user:senha@localhost:5432/bills
JWT_SECRET=um-segredo-com-pelo-menos-10-caracteres
NODE_ENV=development
```

`DIRECT_URL` é usada pelo Prisma para migrações quando o banco fica atrás de um pooler (Supabase, Neon etc.). Localmente pode ser igual à `DATABASE_URL`.

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor com recarga automática (tsx) |
| `npm run build` | Gera o Prisma Client e compila para `dist/` |
| `npm start` | Roda o build |

## Endpoints

Todas as rotas ficam sob `/api` e, exceto cadastro e login, exigem `Authorization: Bearer <token>`.

| Recurso | Base | Observação |
| --- | --- | --- |
| Moradores | `/api/members` | `POST /register`, `POST /login`, `GET/PUT /me`, `GET /` |
| Entradas | `/api/incomes` | salário, extra, vale; pessoais ou da casa (`scope=mine\|house\|available\|all`) |
| Contas | `/api/expenses` | compartilhadas ou "só minha" |
| Dívidas | `/api/debts` | pessoais ou da família |
| Compras | `/api/supplies` | estimado x real, pago em dinheiro ou vale |
| A receber | `/api/receivables` | "Quem me deve" e vendas, com parcelas (só o dono vê) |
| Fechamento | `/api/settlement` | rateio e saldo do mês |

- Documentação interativa (Swagger): `http://localhost:3333/docs`
- Health check: `GET /health`

## Modelo de dados

`House` agrupa tudo. Cada `Member` pertence a uma casa e tem renda fixa e chave Pix opcional. `Income`, `Expense`, `Debt` e `SupplyChecklist` são ligados à casa e a um mês. O schema completo está em [`prisma/schema.prisma`](prisma/schema.prisma).

## Estrutura

```
src/
├── config/        # env (Zod) e Swagger
├── controllers/   # entrada HTTP
├── services/      # regras de negócio
├── schemas/       # validação com Zod
├── routes/        # rotas por recurso
├── middlewares/   # autenticação JWT
├── utils/         # cálculo do rateio
└── server.ts
```
