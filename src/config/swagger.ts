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
          name: { type: "string", example: "Pedro" },
          email: {
            type: "string",
            format: "email",
            example: "pedro@bills.com",
          },
          password: { type: "string", minLength: 6, example: "123456" },
          monthlyIncome: { type: "number", example: 3500 },
          pixKey: { type: "string", example: "pedro@pix.com" },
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
            example: "pedro@bills.com",
          },
          password: { type: "string", example: "123456" },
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
