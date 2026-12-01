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
          password: { type: "string", minLength: 6, example: "123456" },
          monthlyIncome: { type: "number", example: 3500 },
          pixKey: { type: "string", example: "morador@pix.com" },
          role: {
            type: "string",
            enum: ["admin", "resident"],
            example: "admin",
          },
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
        },
      },
      SupplyInput: {
        type: "object",
        required: ["itemName", "category", "billingMonth"],
        properties: {
          itemName: { type: "string", example: "Detergente Neutro" },
          category: { type: "string", example: "Limpeza" },
          estimatedCost: { type: "number", example: 3.5 },
          actualCost: { type: "number", example: 0 },
          isPurchased: { type: "boolean", example: false },
          billingMonth: { type: "string", example: "2026-10" },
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
        summary: "Listar itens da compra de início de mês",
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
    "/api/supplies/{id}": {
      get: {
        tags: ["Lista de Compras"],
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
    "/api/incomes": {
      get: {
        tags: ["Entradas"],
        summary: "Listar entradas da casa no mês",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "month", in: "query", schema: { type: "string", example: "2026-11" } },
          { name: "mine", in: "query", schema: { type: "boolean" }, description: "true = só as minhas" },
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
        summary: "Editar entrada (só quem lançou)",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          content: { "application/json": { schema: { $ref: "#/components/schemas/IncomeInput" } } },
        },
        responses: { 200: { description: "Atualizada" }, 403: { description: "Não é sua" } },
      },
      delete: {
        tags: ["Entradas"],
        summary: "Excluir entrada (só quem lançou)",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { 200: { description: "Excluída" }, 403: { description: "Não é sua" } },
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
        responses: { 200: { description: "Alternada" } },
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
    "/api/settlement": {
      get: {
        tags: ["Fechamento Mensal"],
        summary: "Consultar balanço do mês, rateio proporcional e dados Pix",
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
          400: { description: "Parâmetro month ausente" },
          401: { description: "Não autorizado" },
        },
      },
    },
  },
};
