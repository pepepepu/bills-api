import { SPENDING_CATEGORIES } from "../schemas/spending.schema.js";
import { SUPPLY_CATEGORIES } from "../schemas/supply.schema.js";

export const swaggerDocument = {
  openapi: "3.0.0",
  info: {
    title: "Bills API",
    version: "1.0.0",
    description: "API de Gestão Financeira Doméstica e Rateio Proporcional",
  },
  servers: [
    {
      url: "http://localhost:3333",
      description: "Servidor Local de Desenvolvimento",
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
    schemas: {
      RegisterMemberInput: {
        type: "object",
        required: ["name", "email", "password", "monthlyIncome"],
        properties: {
          houseName: { type: "string", example: "Casa Principal" },
          houseId: { type: "string", format: "uuid" },
          name: { type: "string", example: "Nome do morador" },
          email: {
            type: "string",
            format: "email",
            example: "morador@email.com",
          },
          password: {
            type: "string",
            minLength: 8,
            maxLength: 72,
            example: "senha-forte-123",
          },
          monthlyIncome: { type: "number", example: 3500 },
          pixKey: { type: "string", example: "morador@pix.com" },
        },
      },
      LoginInput: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: {
            type: "string",
            format: "email",
            example: "morador@email.com",
          },
          password: { type: "string", example: "123456" },
        },
      },
      IncomeInput: {
        type: "object",
        required: ["title", "amount", "billingMonth"],
        properties: {
          title: { type: "string", example: "Freela site" },
          amount: { type: "number", example: 850 },
          kind: {
            type: "string",
            enum: ["salary", "extra", "voucher"],
            description:
              "salary = salário fixo; extra = valor variável que soma na renda do membro no rateio; voucher = vale/benefício (fora do líquido)",
            example: "extra",
          },
          received: { type: "boolean", example: false },
          billingMonth: { type: "string", example: "2026-11" },
          isShared: {
            type: "boolean",
            example: false,
            description:
              "Entrada da casa: qualquer morador altera; extras da casa não entram na renda de ninguém no rateio.",
          },
          expectedDate: {
            type: "string",
            format: "date-time",
            nullable: true,
            description: "Previsão de entrada.",
          },
        },
      },
      CreditCardInput: {
        type: "object",
        required: ["bank", "limit", "closingDay", "dueDay"],
        properties: {
          bank: {
            type: "string",
            enum: ["nubank", "mercado_pago", "picpay", "inter", "meliuz", "caixa", "banco_do_brasil", "bradesco", "itau", "santander", "c6", "neon", "pagbank", "will", "btg", "xp", "outro"],
            example: "nubank",
          },
          limit: { type: "number", example: 5000 },
          initialUsedLimit: { type: "number", example: 0 },
          closingDay: { type: "integer", minimum: 1, maximum: 31, example: 3 },
          dueDay: { type: "integer", minimum: 1, maximum: 31, example: 10 },
        },
      },
      CreditCardPaymentInput: {
        type: "object",
        required: ["amount", "month", "year"],
        properties: {
          amount: { type: "number", example: 200 },
          month: { type: "integer", minimum: 1, maximum: 12, example: 12 },
          year: { type: "integer", example: 2026 },
          paidAt: { type: "string", format: "date-time" },
          note: { type: "string", example: "Pagamento parcial" },
          source: {
            type: "string",
            enum: ["own_money", "borrowed"],
            default: "own_money",
            description:
              "borrowed abate a fatura sem descontar do dinheiro do mês e cria a dívida informada em loan.",
          },
          loan: {
            type: "object",
            nullable: true,
            description:
              "Obrigatório com source = borrowed. A dívida é pessoal, fica fora do rateio e tem o valor do pagamento.",
            required: ["creditorName", "dueDate"],
            properties: {
              creditorName: { type: "string", example: "João" },
              description: { type: "string", example: "Ajuda na fatura" },
              dueDate: { type: "string", format: "date", example: "2027-01-10" },
              creditorPixKey: { type: "string", example: "joao@pix.com" },
            },
          },
          idempotencyKey: {
            type: "string",
            minLength: 8,
            maxLength: 100,
            example: "5f0c7c1e-6f0b-4d5c-9b0a-0e6d8f5f2a11",
            description:
              "Repetir a mesma chave no mesmo cartão devolve o pagamento já criado, sem duplicar.",
          },
        },
      },
      InvoiceStatement: {
        type: "object",
        description: "Todos os valores terminados em Cents são centavos inteiros.",
        properties: {
          creditCardId: { type: "string", format: "uuid" },
          bank: { type: "string", example: "nubank" },
          billingMonth: { type: "string", example: "2027-01" },
          period: {
            type: "object",
            properties: {
              cycleStart: { type: "string", format: "date", example: "2026-11-22" },
              cycleEnd: { type: "string", format: "date", example: "2026-12-21" },
            },
          },
          dueDate: { type: "string", format: "date", example: "2026-12-28" },
          status: {
            type: "string",
            enum: ["open", "closed", "paid", "covered", "overdue"],
          },
          limitCents: { type: "integer", example: 39000 },
          availableLimitCents: { type: "integer", example: 39000 },
          groups: {
            type: "object",
            description:
              "spendings, subscriptions, expenses, debts e payments, cada um com totalCents e items.",
          },
          summary: {
            type: "object",
            properties: {
              totalCents: { type: "integer", example: 17738 },
              previousBalanceCents: { type: "integer", example: 0 },
              creditCarriedInCents: { type: "integer", example: 5898 },
              paymentsCents: { type: "integer", example: 27056 },
              laterPaymentsCents: { type: "integer", example: 0 },
              coveredByInitialLimitCents: { type: "integer", example: 0 },
              remainingCents: { type: "integer", example: 0 },
              previousRemainingCents: { type: "integer", example: 0 },
              creditCarriedOutCents: { type: "integer", example: 15216 },
              result: {
                type: "object",
                properties: {
                  kind: { type: "string", enum: ["credit", "remaining", "settled"] },
                  cents: { type: "integer", example: 15216 },
                },
              },
              equation: {
                type: "string",
                example: "58,98 + 270,56 − 177,38 = 152,16",
              },
              terms: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    key: { type: "string", example: "payments" },
                    sign: { type: "integer", enum: [1, -1] },
                    cents: { type: "integer", example: 27056 },
                  },
                },
              },
            },
          },
        },
      },
      ExpenseInput: {
        type: "object",
        required: ["title", "amount", "frequency", "billingMonth"],
        properties: {
          title: { type: "string", example: "Conta de Energia" },
          amount: { type: "number", example: 280.5 },
          frequency: {
            type: "string",
            enum: ["monthly", "weekly", "daily"],
            example: "monthly",
          },
          dueDate: { type: "string", format: "date-time" },
          isShared: { type: "boolean", example: true },
          paidByMemberId: { type: "string", format: "uuid" },
          status: {
            type: "string",
            enum: ["pending", "paid_by_pool", "paid_by_member"],
            example: "pending",
          },
          billingMonth: { type: "string", example: "2026-10" },
          creditCardId: { type: "string", format: "uuid", nullable: true },
        },
      },
      DebtInput: {
        type: "object",
        required: ["title", "amount", "type", "targetMonth"],
        properties: {
          debtorMemberId: { type: "string", format: "uuid" },
          title: { type: "string", example: "Compra de Farmácia Individual" },
          amount: { type: "number", example: 85.0 },
          type: {
            type: "string",
            enum: ["individual", "family"],
            example: "individual",
          },
          status: {
            type: "string",
            enum: ["open", "paid", "postponed", "rolled_over"],
            example: "open",
          },
          targetMonth: { type: "string", example: "2026-10" },
          dueDate: { type: "string", format: "date-time" },
          installmentNumber: {
            type: "integer",
            example: 2,
            description:
              "Parcela deste mês. As seguintes são criadas nos próximos meses (só no POST).",
          },
          installmentTotal: { type: "integer", example: 4 },
          creditorName: { type: "string", example: "Nome de quem recebe" },
          creditorPixKey: { type: "string", example: "chave@pix.com" },
          creditCardId: { type: "string", format: "uuid", nullable: true },
        },
      },
      SubscriptionInput: {
        type: "object",
        required: ["title", "amount", "type", "billingDay", "startMonth"],
        properties: {
          title: { type: "string", example: "Netflix" },
          amount: { type: "number", example: 55.9 },
          type: {
            type: "string",
            enum: ["individual", "family"],
            description:
              "individual: só o assinante vê. family: cobrada de todos da casa e entra no rateio.",
          },
          splitCount: {
            type: "integer",
            example: 2,
            description: "Em quantas pessoas é dividida, contando o assinante.",
          },
          billingDay: { type: "integer", example: 10 },
          startMonth: { type: "string", example: "2026-11" },
          endMonth: {
            type: "string",
            example: "2027-10",
            nullable: true,
            description: "Último mês cobrado (prazo). Nulo = sem prazo.",
          },
          creditCardId: { type: "string", format: "uuid", nullable: true },
        },
      },
      SupplyInput: {
        type: "object",
        required: ["itemName", "category", "billingMonth"],
        properties: {
          itemName: { type: "string", example: "Detergente Neutro" },
          category: {
            type: "string",
            enum: [...SUPPLY_CATEGORIES],
            example: "Limpeza",
          },
          estimatedCost: { type: "number", example: 3.5 },
          actualCost: { type: "number", example: 0 },
          isPurchased: { type: "boolean", example: false },
          billingMonth: { type: "string", example: "2026-10" },
          isShared: {
            type: "boolean",
            example: true,
            description: "true = da casa; false = pessoal (só quem lançou vê).",
          },
          paymentMethod: {
            type: "string",
            enum: ["cash", "voucher", "card"],
            example: "cash",
            description: "cash = dinheiro; voucher = vale; card = cartão.",
          },
          creditCardId: {
            type: "string",
            format: "uuid",
            nullable: true,
            description: "Obrigatório com paymentMethod = card.",
          },
        },
      },
      SpendingFields: {
        type: "object",
        properties: {
          description: { type: "string", maxLength: 80, example: "Almoço" },
          amount: {
            type: "number",
            example: 32.9,
            description: "Maior que zero, com até 2 casas decimais.",
          },
          spentAt: { type: "string", format: "date", example: "2026-12-18" },
          spendingCategory: {
            type: "string",
            enum: [...SPENDING_CATEGORIES],
            example: "Alimentação",
          },
          isShared: {
            type: "boolean",
            example: true,
            description: "true = da casa; false = pessoal.",
          },
          paymentMethod: {
            type: "string",
            enum: ["cash", "voucher", "card"],
            example: "cash",
          },
          creditCardId: {
            type: "string",
            format: "uuid",
            nullable: true,
            description: "Obrigatório no cartão e vazio nas outras formas.",
          },
          paidByMemberId: {
            type: "string",
            format: "uuid",
            nullable: true,
            description:
              "Usado em gastos da casa em dinheiro ou vale. No cartão é o dono do cartão; no pessoal, quem lançou.",
          },
        },
      },
      SpendingInput: {
        allOf: [
          { $ref: "#/components/schemas/SpendingFields" },
          {
            type: "object",
            required: [
              "description",
              "amount",
              "spentAt",
              "spendingCategory",
              "paymentMethod",
            ],
          },
        ],
      },
      SpendingUpdate: {
        allOf: [
          { $ref: "#/components/schemas/SpendingFields" },
          {
            type: "object",
            properties: {
              confirmDate: {
                type: "boolean",
                enum: [true],
                description:
                  "Confirma a data atual e tira o gasto da revisão de datas.",
              },
            },
          },
        ],
      },
      SpendingConversion: {
        allOf: [
          { $ref: "#/components/schemas/SpendingFields" },
          { type: "object", required: ["amount", "spentAt"] },
        ],
      },
      SpendingWarning: {
        type: "object",
        properties: {
          code: {
            type: "string",
            enum: [
              "CARD_LIMIT_EXCEEDED",
              "INVOICE_CLOSED",
              "INVOICE_PAID",
              "INVOICE_OVERDUE",
            ],
          },
          message: { type: "string" },
          creditCardId: { type: "string", format: "uuid" },
          details: {
            type: "object",
            nullable: true,
            description:
              "Valores em reais. Nulo quando o cartão é de outro morador.",
          },
        },
      },
      ReceivableInput: {
        type: "object",
        required: ["debtorName", "title", "originalAmount", "firstDueDate"],
        properties: {
          kind: {
            type: "string",
            enum: ["personal", "sale"],
            example: "personal",
            description: "personal = Quem me deve; sale = venda.",
          },
          debtorName: { type: "string", example: "João" },
          debtorPhone: {
            type: "string",
            nullable: true,
            example: "(11) 98888-7777",
            description: "10 a 13 dígitos; a máscara é removida.",
          },
          title: { type: "string", example: "Empréstimo do mercado" },
          originalAmount: { type: "number", example: 300 },
          discount: {
            type: "number",
            example: 0,
            description: "Desconto fixo em R$ (menor que o valor).",
          },
          saleDate: { type: "string", format: "date-time", nullable: true },
          firstDueDate: {
            type: "string",
            format: "date-time",
            description:
              "Vencimento da 1ª parcela; as demais vencem mês a mês. No PUT só muda sem parcelas pagas.",
          },
          installmentTotal: { type: "integer", minimum: 1, maximum: 60, example: 3 },
          paidInstallments: {
            type: "integer",
            minimum: 0,
            example: 0,
            description: "Só no POST: quantas das primeiras parcelas já foram pagas.",
          },
          paymentMethod: {
            type: "string",
            enum: ["pix", "cash", "card", "boleto", "other"],
            nullable: true,
          },
          notes: { type: "string", nullable: true },
        },
      },
      ReceivableInstallment: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          receivableId: { type: "string", format: "uuid" },
          number: { type: "integer", example: 1 },
          amount: { type: "string", example: "100.00" },
          dueDate: { type: "string", format: "date-time" },
          paidAt: { type: "string", format: "date-time", nullable: true },
        },
      },
      Receivable: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          houseId: { type: "string", format: "uuid" },
          memberId: { type: "string", format: "uuid" },
          kind: { type: "string", enum: ["personal", "sale"] },
          debtorName: { type: "string" },
          debtorPhone: { type: "string", nullable: true },
          title: { type: "string" },
          originalAmount: { type: "string", example: "300.00" },
          discount: { type: "string", example: "0.00" },
          amount: {
            type: "string",
            example: "300.00",
            description: "Valor final (original - desconto).",
          },
          saleDate: { type: "string", format: "date-time", nullable: true },
          paymentMethod: { type: "string", nullable: true },
          notes: { type: "string", nullable: true },
          createdAt: { type: "string", format: "date-time" },
          installments: {
            type: "array",
            items: { $ref: "#/components/schemas/ReceivableInstallment" },
          },
          status: {
            type: "string",
            enum: ["open", "partial", "paid", "overdue"],
            description:
              "paid = todas pagas; overdue = alguma em aberto vencida; partial = alguma paga; open = nenhuma paga.",
          },
          paidCount: { type: "integer", example: 1 },
          installmentTotal: { type: "integer", example: 3 },
          receivedAmount: { type: "number", example: 100 },
          remainingAmount: { type: "number", example: 200 },
          nextDueDate: { type: "string", format: "date-time", nullable: true },
        },
      },
    },
  },
  paths: {
    "/api/members/register": {
      post: {
        tags: ["Membros"],
        summary: "Cadastrar membro e/ou criar casa",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RegisterMemberInput" },
            },
          },
        },
        responses: {
          201: { description: "Membro criado com sucesso" },
          400: { description: "Erro de validação ou e-mail duplicado" },
        },
      },
    },
    "/api/members/login": {
      post: {
        tags: ["Membros"],
        summary: "Autenticar membro",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/LoginInput" },
            },
          },
        },
        responses: {
          200: { description: "Autenticado com sucesso" },
          401: { description: "Credenciais inválidas" },
        },
      },
    },
    "/api/notifications/test": {
      post: {
        tags: ["Notificações"],
        summary: "Enviar um e-mail de lembrete de teste para o próprio usuário",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "E-mail enviado" },
          400: { description: "E-mail não configurado ou falha no envio" },
        },
      },
    },
    "/api/notifications/run": {
      post: {
        tags: ["Notificações"],
        summary:
          "Rodada diária de lembretes (agendador). Exige o header x-cron-secret.",
        parameters: [
          {
            in: "header",
            name: "x-cron-secret",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Resumo dos envios" },
          401: { description: "Segredo inválido" },
        },
      },
    },
    "/api/members/me": {
      get: {
        tags: ["Membros"],
        summary: "Obter dados do membro logado",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Dados do token autenticado" },
          401: { description: "Não autorizado" },
        },
      },
      put: {
        tags: ["Membros"],
        summary: "Atualizar os dados do membro logado",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", example: "Fulano" },
                  monthlyIncome: { type: "number", example: 3500 },
                  pixKey: { type: "string", nullable: true },
                  cycleStartDay: {
                    type: "integer",
                    minimum: 1,
                    maximum: 28,
                    example: 25,
                    description:
                      "Dia em que começa a janela de pagamentos. 25 = o mês de dezembro vai de 25/11 a 24/12.",
                  },
                  email: {
                    type: "string",
                    format: "email",
                    description: "Novo e-mail de login. Exige currentPassword.",
                  },
                  currentPassword: { type: "string" },
                  emailNotifications: { type: "boolean", example: true },
                  notifyDaysBefore: {
                    type: "integer",
                    minimum: 0,
                    maximum: 7,
                    example: 2,
                  },
                  notifyOverdue: { type: "boolean", example: true },
                  themePreference: {
                    type: "string",
                    enum: ["light", "dark", "system"],
                    example: "dark",
                  },
                  sellerMode: {
                    type: "boolean",
                    example: false,
                    description: "Modo vendedor (libera a aba de vendas).",
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Membro atualizado" },
          400: { description: "Dados inválidos" },
          401: { description: "Não autorizado" },
        },
      },
    },
    "/api/members": {
      get: {
        tags: ["Membros"],
        summary: "Listar membros da mesma casa",
        description:
          "Nome e chave Pix de todos. email e monthlyIncome vêm nulos para os outros moradores.",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Lista de membros cadastrados" },
          401: { description: "Não autorizado" },
        },
      },
    },
    "/api/expenses": {
      get: {
        tags: ["Despesas"],
        summary: "Listar despesas da casa",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "month",
            in: "query",
            schema: { type: "string", example: "2026-10" },
          },
          {
            name: "frequency",
            in: "query",
            schema: { type: "string", enum: ["monthly", "weekly", "daily"] },
          },
        ],
        responses: {
          200: { description: "Lista de despesas" },
          401: { description: "Não autorizado" },
        },
      },
      post: {
        tags: ["Despesas"],
        summary: "Cadastrar nova despesa",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ExpenseInput" },
            },
          },
        },
        responses: {
          201: { description: "Despesa criada com sucesso" },
          400: { description: "Dados inválidos" },
          401: { description: "Não autorizado" },
        },
      },
    },
    "/api/expenses/{id}": {
      get: {
        tags: ["Despesas"],
        summary: "Buscar despesa por ID",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Despesa encontrada" },
          404: { description: "Despesa não encontrada" },
        },
      },
      put: {
        tags: ["Despesas"],
        summary: "Atualizar despesa",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ExpenseInput" },
            },
          },
        },
        responses: {
          200: { description: "Despesa atualizada com sucesso" },
          400: { description: "Dados inválidos" },
        },
      },
      delete: {
        tags: ["Despesas"],
        summary: "Excluir despesa",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Despesa excluída com sucesso" },
          400: { description: "Erro ao excluir despesa" },
        },
      },
    },
    "/api/debts": {
      get: {
        tags: ["Dívidas"],
        summary: "Listar dívidas",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "month",
            in: "query",
            schema: { type: "string", example: "2026-10" },
          },
          {
            name: "type",
            in: "query",
            schema: { type: "string", enum: ["individual", "family"] },
          },
        ],
        responses: {
          200: { description: "Lista de dívidas" },
          401: { description: "Não autorizado" },
        },
      },
      post: {
        tags: ["Dívidas"],
        summary: "Cadastrar nova dívida",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/DebtInput" },
            },
          },
        },
        responses: {
          201: { description: "Dívida criada com sucesso" },
          400: { description: "Dados inválidos" },
          401: { description: "Não autorizado" },
        },
      },
    },
    "/api/debts/{id}": {
      get: {
        tags: ["Dívidas"],
        summary: "Buscar dívida por ID",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Dívida encontrada" },
          404: { description: "Dívida não encontrada" },
        },
      },
      put: {
        tags: ["Dívidas"],
        summary: "Atualizar dívida",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/DebtInput" },
            },
          },
        },
        responses: {
          200: { description: "Dívida atualizada com sucesso" },
          400: { description: "Dados inválidos" },
        },
      },
      delete: {
        tags: ["Dívidas"],
        summary: "Excluir dívida",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        description:
          "Com scope=following numa dívida parcelada, exclui também as parcelas seguintes.",
        responses: {
          200: { description: "Dívida excluída com sucesso" },
          400: { description: "Erro ao excluir dívida" },
        },
      },
    },
    "/api/debts/{id}/postpone": {
      patch: {
        tags: ["Dívidas"],
        summary: "Adiar vencimento de dívida",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["newDueDate"],
                properties: {
                  newDueDate: { type: "string", format: "date-time" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Dívida adiada com sucesso" },
          400: { description: "Dados inválidos" },
        },
      },
    },
    "/api/debts/{id}/rollover": {
      patch: {
        tags: ["Dívidas"],
        summary: "Transferir dívida para o mês seguinte",
        description:
          "Repetir para o mesmo mês devolve a dívida já criada; para outro mês responde 409.",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["nextMonth"],
                properties: {
                  nextMonth: { type: "string", example: "2026-11" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Dívida transferida com sucesso" },
          400: { description: "Dados inválidos" },
        },
      },
    },
    "/api/supplies": {
      get: {
        tags: ["Lista de Compras"],
        deprecated: true,
        summary: "Listar itens da compra de início de mês",
        description:
          "As rotas /supplies serão retiradas na próxima limpeza. Use /spendings.",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "month",
            in: "query",
            schema: { type: "string", example: "2026-10" },
          },
        ],
        responses: {
          200: { description: "Lista de compras" },
          401: { description: "Não autorizado" },
        },
      },
      post: {
        tags: ["Lista de Compras"],
        deprecated: true,
        summary: "Adicionar item à lista de compras",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SupplyInput" },
            },
          },
        },
        responses: {
          201: { description: "Item adicionado com sucesso" },
          400: { description: "Dados inválidos" },
        },
      },
    },
    "/api/supplies/categories": {
      get: {
        tags: ["Lista de Compras"],
        deprecated: true,
        summary: "Categorias aceitas (opções do select)",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Lista de nomes" },
          401: { description: "Não autorizado" },
        },
      },
    },
    "/api/supplies/{id}": {
      get: {
        tags: ["Lista de Compras"],
        deprecated: true,
        summary: "Buscar item da lista por ID",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Item encontrado" },
          404: { description: "Item não encontrado" },
        },
      },
      put: {
        tags: ["Lista de Compras"],
        deprecated: true,
        summary: "Atualizar item da lista",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SupplyInput" },
            },
          },
        },
        responses: {
          200: { description: "Item atualizado com sucesso" },
          400: { description: "Dados inválidos" },
        },
      },
      delete: {
        tags: ["Lista de Compras"],
        deprecated: true,
        summary: "Excluir item da lista",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Item excluído com sucesso" },
          400: { description: "Erro ao excluir" },
        },
      },
    },
    "/api/supplies/{id}/toggle": {
      patch: {
        tags: ["Lista de Compras"],
        deprecated: true,
        summary: "Marcar ou desmarcar item como comprado",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  actualCost: { type: "number", example: 4.2 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Status do item alternado" },
          400: { description: "Dados inválidos" },
        },
      },
    },
    "/api/spendings": {
      get: {
        tags: ["Gastos"],
        summary: "Listar gastos registrados",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "month", in: "query", schema: { type: "string", example: "2027-01" } },
          {
            name: "category",
            in: "query",
            schema: { type: "string", enum: [...SPENDING_CATEGORIES] },
          },
          {
            name: "paymentMethod",
            in: "query",
            schema: { type: "string", enum: ["cash", "voucher", "card"] },
          },
          { name: "creditCardId", in: "query", schema: { type: "string", format: "uuid" } },
          {
            name: "scope",
            in: "query",
            schema: { type: "string", enum: ["all", "house", "mine"] },
            description: "house = da casa; mine = só meus pessoais; all (padrão) = os dois.",
          },
          { name: "needsDateReview", in: "query", schema: { type: "boolean" } },
        ],
        responses: {
          200: { description: "Lista de gastos, do mais recente ao mais antigo" },
          400: { description: "Dados inválidos" },
          401: { description: "Não autorizado" },
        },
      },
      post: {
        tags: ["Gastos"],
        summary: "Registrar gasto",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SpendingInput" },
            },
          },
        },
        responses: {
          201: { description: "Gasto registrado, com avisos em warnings" },
          400: { description: "Dados inválidos" },
          401: { description: "Não autorizado" },
        },
      },
    },
    "/api/spendings/categories": {
      get: {
        tags: ["Gastos"],
        summary: "Categorias de gastos",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Lista de nomes" },
          401: { description: "Não autorizado" },
        },
      },
    },
    "/api/spendings/legacy-pending": {
      get: {
        tags: ["Gastos"],
        summary: "Listar itens antigos não comprados",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Lista de itens pendentes" },
          401: { description: "Não autorizado" },
        },
      },
    },
    "/api/spendings/legacy-pending/{id}/convert": {
      post: {
        tags: ["Gastos"],
        summary: "Registrar item pendente como gasto",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SpendingConversion" },
            },
          },
        },
        responses: {
          200: { description: "Gasto registrado, com avisos em warnings" },
          400: { description: "Dados inválidos" },
          404: { description: "Item pendente não encontrado" },
        },
      },
    },
    "/api/spendings/{id}": {
      get: {
        tags: ["Gastos"],
        summary: "Buscar gasto por ID",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          200: { description: "Gasto encontrado" },
          404: { description: "Gasto não encontrado" },
        },
      },
      put: {
        tags: ["Gastos"],
        summary: "Atualizar gasto",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SpendingUpdate" },
            },
          },
        },
        responses: {
          200: { description: "Gasto atualizado, com avisos em warnings" },
          400: { description: "Dados inválidos" },
          404: { description: "Gasto não encontrado" },
        },
      },
      delete: {
        tags: ["Gastos"],
        summary: "Excluir gasto ou item pendente",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          200: { description: "Gasto excluído, com avisos em warnings" },
          404: { description: "Gasto não encontrado" },
        },
      },
    },
    "/api/incomes": {
      get: {
        tags: ["Entradas"],
        summary: "Listar entradas da casa no mês",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "month", in: "query", schema: { type: "string", example: "2026-11" } },
          {
            name: "scope",
            in: "query",
            schema: { type: "string", enum: ["mine", "house", "available", "all"] },
            description:
              "mine = só minhas pessoais; house = entradas da casa; available e all (padrão) = minhas pessoais + as da casa. Entradas pessoais de outros moradores nunca são devolvidas.",
          },
          { name: "kind", in: "query", schema: { type: "string", enum: ["salary", "extra", "voucher"] } },
          { name: "mine", in: "query", schema: { type: "boolean" }, description: "true = scope=mine (legado)" },
        ],
        responses: { 200: { description: "Lista de entradas" } },
      },
      post: {
        tags: ["Entradas"],
        summary: "Registrar entrada (do membro logado)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/IncomeInput" } } },
        },
        responses: { 201: { description: "Entrada criada" }, 400: { description: "Dados inválidos" } },
      },
    },
    "/api/incomes/copy": {
      post: {
        tags: ["Entradas"],
        summary: "Copiar salário e vales do membro de um mês para outro",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  fromMonth: { type: "string", example: "2026-10" },
                  toMonth: { type: "string", example: "2026-11" },
                },
              },
            },
          },
        },
        responses: { 201: { description: "Quantidade copiada" } },
      },
    },
    "/api/incomes/{id}": {
      get: {
        tags: ["Entradas"],
        summary: "Buscar entrada",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { 200: { description: "Entrada" }, 404: { description: "Não encontrada" } },
      },
      put: {
        tags: ["Entradas"],
        summary: "Editar entrada (pessoal: só quem lançou; da casa: qualquer morador)",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          content: { "application/json": { schema: { $ref: "#/components/schemas/IncomeInput" } } },
        },
        responses: { 200: { description: "Atualizada" }, 403: { description: "Só quem lançou muda entre pessoal e da casa" }, 404: { description: "Não encontrada" } },
      },
      delete: {
        tags: ["Entradas"],
        summary: "Excluir entrada (pessoal: só quem lançou; da casa: qualquer morador)",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { 200: { description: "Excluída" }, 404: { description: "Não encontrada" } },
      },
    },
    "/api/incomes/{id}/toggle": {
      patch: {
        tags: ["Entradas"],
        summary: "Marcar/desmarcar como recebida",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { 200: { description: "Alternada" }, 404: { description: "Não encontrada" } },
      },
    },
    "/api/subscriptions": {
      get: {
        tags: ["Assinaturas"],
        summary:
          "Listar assinaturas (com month: só as que cobram no mês, com dueDate, shareAmount e paid)",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "month", in: "query", schema: { type: "string", example: "2026-11" } },
        ],
        responses: { 200: { description: "Lista de assinaturas" } },
      },
      post: {
        tags: ["Assinaturas"],
        summary: "Criar assinatura (o assinante é quem está logado)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SubscriptionInput" },
            },
          },
        },
        responses: { 201: { description: "Criada" }, 400: { description: "Dados inválidos" } },
      },
    },
    "/api/subscriptions/{id}": {
      get: {
        tags: ["Assinaturas"],
        summary: "Buscar assinatura",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Encontrada" }, 404: { description: "Não encontrada" } },
      },
      put: {
        tags: ["Assinaturas"],
        summary: "Atualizar assinatura",
        description:
          "Faturas fechadas e meses passados mantêm o valor e o cartão que tinham.",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SubscriptionInput" },
            },
          },
        },
        responses: { 200: { description: "Atualizada" } },
      },
      delete: {
        tags: ["Assinaturas"],
        summary:
          "Remover assinatura. Com month, encerra a partir desse mês e mantém o histórico.",
        security: [{ bearerAuth: [] }],
        parameters: [
          ...[{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          { name: "month", in: "query", schema: { type: "string", example: "2026-12" } },
        ],
        responses: { 200: { description: "Removida ou encerrada" } },
      },
    },
    "/api/subscriptions/{id}/toggle": {
      patch: {
        tags: ["Assinaturas"],
        summary: "Marcar/desmarcar como paga no mês",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["month"],
                properties: { month: { type: "string", example: "2026-11" } },
              },
            },
          },
        },
        responses: { 200: { description: "Alternada" } },
      },
    },
    "/api/receivables": {
      get: {
        tags: ["A receber"],
        summary: "Listar meus valores a receber (só do membro logado)",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "kind", in: "query", schema: { type: "string", enum: ["personal", "sale"] } },
          { name: "status", in: "query", schema: { type: "string", enum: ["open", "partial", "paid", "overdue"] } },
        ],
        responses: {
          200: {
            description: "Lista",
            content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/Receivable" } } } },
          },
          400: { description: "Filtro inválido" },
        },
      },
      post: {
        tags: ["A receber"],
        summary: "Criar valor a receber; gera as parcelas mensais",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/ReceivableInput" } } },
        },
        responses: {
          201: { description: "Criado", content: { "application/json": { schema: { $ref: "#/components/schemas/Receivable" } } } },
          400: { description: "Dados inválidos" },
        },
      },
    },
    "/api/receivables/{id}": {
      get: {
        tags: ["A receber"],
        summary: "Buscar valor a receber",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          200: { description: "Encontrado", content: { "application/json": { schema: { $ref: "#/components/schemas/Receivable" } } } },
          404: { description: "Não encontrada" },
        },
      },
      put: {
        tags: ["A receber"],
        summary:
          "Atualizar. Valor, desconto, parcelas e 1º vencimento só mudam sem parcelas pagas (recria as parcelas).",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          content: { "application/json": { schema: { $ref: "#/components/schemas/ReceivableInput" } } },
        },
        responses: {
          200: { description: "Atualizado", content: { "application/json": { schema: { $ref: "#/components/schemas/Receivable" } } } },
          400: { description: "Dados inválidos ou já há parcelas pagas" },
          404: { description: "Não encontrada" },
        },
      },
      delete: {
        tags: ["A receber"],
        summary: "Excluir valor a receber",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Excluído" }, 404: { description: "Não encontrada" } },
      },
    },
    "/api/receivables/{id}/installments/{installmentId}/toggle": {
      patch: {
        tags: ["A receber"],
        summary: "Dar baixa na parcela ou estornar",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          { name: "installmentId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          200: { description: "Alternada", content: { "application/json": { schema: { $ref: "#/components/schemas/Receivable" } } } },
          404: { description: "Não encontrada" },
        },
      },
    },
    "/api/receivables/{id}/pay": {
      patch: {
        tags: ["A receber"],
        summary: "Quitar todas as parcelas em aberto",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          200: { description: "Quitado", content: { "application/json": { schema: { $ref: "#/components/schemas/Receivable" } } } },
          404: { description: "Não encontrada" },
        },
      },
    },
    "/api/credit-cards": {
      get: {
        tags: ["Cartões de Crédito"],
        summary: "Listar cartões com limite, fatura e pagamentos do mês",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "month", in: "query", schema: { type: "string", example: "12" } },
          { name: "year", in: "query", schema: { type: "integer", example: 2026 } },
          { name: "available", in: "query", schema: { type: "boolean" }, description: "true = só cartões com limite disponível no mês." },
          { name: "archived", in: "query", schema: { type: "boolean" }, description: "true = só os cartões arquivados. Sem ele, só os ativos." },
        ],
        responses: { 200: { description: "Lista de cartões" }, 401: { description: "Não autorizado" } },
      },
      post: {
        tags: ["Cartões de Crédito"],
        summary: "Cadastrar cartão",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/CreditCardInput" } } } },
        responses: { 201: { description: "Cartão criado" }, 400: { description: "Dados inválidos" } },
      },
    },
    "/api/credit-cards/summary": {
      get: {
        tags: ["Cartões de Crédito"],
        summary: "Consolidado de cartões do mês, agenda de faturas e itens vinculados",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "month", in: "query", schema: { type: "string", example: "12" } },
          { name: "year", in: "query", schema: { type: "integer", example: 2026 } },
        ],
        responses: { 200: { description: "Consolidado" } },
      },
    },
    "/api/month-flow": {
      get: {
        tags: ["Resumo"],
        summary: "Dados de vários meses numa resposta (Home e Previsões)",
        description:
          "Para cada mês devolve expenses, debts, subscriptions, cards (o mesmo de /credit-cards/summary, ou null), incomes (scope=available) e supplies, no mesmo formato das rotas individuais, mais remaining: { cash, cardLimit, total } (Restante do mês). Gasto no cartão desconta só de cardLimit; cash cai quando a fatura é paga com dinheiro próprio. Itens da casa entram pela parte do morador no rateio; os do cartão de outro morador não descontam. remaining também traz income, outflow (por grupo), openInvoice, borrowedPayments e houseShare (parte do morador nas contas da casa, de 0 a 1).",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "months",
            in: "query",
            required: true,
            schema: { type: "string", example: "2026-10,2026-11,2026-12" },
            description: "Meses separados por vírgula (até 13).",
          },
        ],
        responses: {
          200: { description: "Lista com um item por mês" },
          400: { description: "Meses inválidos" },
          401: { description: "Não autorizado" },
        },
      },
    },
    "/api/credit-cards/{id}": {
      get: {
        tags: ["Cartões de Crédito"],
        summary: "Detalhe do cartão no mês",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }, ...[
          { name: "month", in: "query", schema: { type: "string", example: "12" } },
          { name: "year", in: "query", schema: { type: "integer", example: 2026 } },
        ]],
        responses: { 200: { description: "Cartão" }, 404: { description: "Não encontrado" } },
      },
      put: {
        tags: ["Cartões de Crédito"],
        summary: "Editar cartão (também aceita PATCH)",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/CreditCardInput" } } } },
        responses: { 200: { description: "Cartão atualizado" }, 404: { description: "Não encontrado" } },
      },
      delete: {
        tags: ["Cartões de Crédito"],
        summary: "Excluir cartão sem histórico",
        description: "Com lançamentos ou pagamentos responde 409: use /archive.",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Excluído" }, 404: { description: "Não encontrado" }, 409: { description: "Cartão com histórico" } },
      },
    },
    "/api/credit-cards/{id}/archive": {
      post: {
        tags: ["Cartões de Crédito"],
        summary: "Arquivar cartão",
        description: "As faturas e os pagamentos continuam contando; o cartão sai das listas e do limite.",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Cartão atualizado" }, 404: { description: "Não encontrado" }, 409: { description: "Há assinaturas ativas no cartão" } },
      },
    },
    "/api/credit-cards/{id}/unarchive": {
      post: {
        tags: ["Cartões de Crédito"],
        summary: "Desarquivar cartão",
        description: "O cartão volta para as listas.",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Cartão atualizado" }, 404: { description: "Não encontrado" } },
      },
    },
    "/api/credit-cards/{id}/invoices/{month}/statement": {
      get: {
        tags: ["Cartões de Crédito"],
        summary: "Extrato completo da fatura",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          { name: "month", in: "path", required: true, schema: { type: "string", example: "2027-01" } },
        ],
        responses: {
          200: { description: "Extrato", content: { "application/json": { schema: { $ref: "#/components/schemas/InvoiceStatement" } } } },
          400: { description: "Mês inválido" },
          404: { description: "Cartão não encontrado" },
        },
      },
    },
    "/api/credit-cards/{id}/payments": {
      post: {
        tags: ["Cartões de Crédito"],
        summary: "Registrar pagamento total ou parcial da fatura",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/CreditCardPaymentInput" } } } },
        responses: { 200: { description: "Envio repetido: devolve o pagamento já criado" }, 201: { description: "Pagamento registrado" }, 409: { description: "Chave já usada em outro pagamento" }, 404: { description: "Não encontrado" } },
      },
    },
    "/api/credit-cards/{id}/payments/{paymentId}": {
      delete: {
        tags: ["Cartões de Crédito"],
        summary: "Estornar pagamento",
        description: "Com dinheiro emprestado, exclui também a dívida do empréstimo se ela ainda estiver em aberto.",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }, { name: "paymentId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Pagamento estornado" }, 404: { description: "Não encontrado" } },
      },
    },
    "/api/settlement": {
      get: {
        tags: ["Fechamento Mensal"],
        summary: "Consultar balanço do mês, rateio proporcional e dados Pix",
        description:
          "Também responde em /api/settlements. Inclui os gastos da casa por quem pagou (no cartão, o dono do cartão). Gastos sem pagador ficam fora da divisão e voltam em spendingsWithoutPayer. As partes somam o total exato, com os centavos que sobram indo para os maiores restos. transfers mostra quem paga a quem; toMemberId nulo é a própria casa. A renda só aparece para o próprio morador.",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "month",
            in: "query",
            required: true,
            schema: { type: "string", example: "2026-10" },
          },
        ],
        responses: {
          200: { description: "Relatório de fechamento calculado com sucesso" },
          400: { description: "Parâmetro month ausente ou inválido" },
          401: { description: "Não autorizado" },
        },
      },
    },
  },
};
