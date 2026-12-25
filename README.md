<div align="center">
 
<img src="docs/banner.png" alt="As contas? Deixa com o bills." width="100%" />
 
# bills. API
### **As contas? Deixa com o bills.**
 
![Runtime](https://img.shields.io/badge/RUNTIME-NODE.JS_20+-363636?style=for-the-badge&labelColor=363636)
![Banco](https://img.shields.io/badge/BANCO-POSTGRESQL-363636?style=for-the-badge&labelColor=363636)
![Sessão](https://img.shields.io/badge/SESS%C3%83O-JWT_3H-363636?style=for-the-badge&labelColor=363636)
![Docs](https://img.shields.io/badge/DOCS-SWAGGER-FF3E9A?style=for-the-badge&labelColor=363636)
 
[Repositório da interface](https://github.com/pepepepu/bills-web) · [Portfólio](https://ippod.vercel.app)
 
<p align="center">
  <i>"O motor por trás do bills: faz o rateio da casa, guarda as contas de cada mês e avisa antes do vencimento."</i>
</p>
 
</div>
 
---
 
## 🧾 01. A CONTA QUE A PLANILHA ERRAVA // O PROJETO
 
Esta é a API do **bills.**, o app que organiza as finanças de uma casa. Ela guarda o mês inteiro, calcula quanto cabe a cada morador e avisa quando algo está para vencer. A interface está em [bills-web](https://github.com/pepepepu/bills-web).
 
O coração do projeto é o rateio proporcional à renda: quem ganha mais no mês assume uma fatia maior das contas compartilhadas, e o que é pessoal fica de fora.
 
A arquitetura tem camadas simples e bem separadas: **rotas → controllers → services → Prisma**, com os schemas do Zod validando tudo o que entra e um middleware de JWT na porta.
 
---
 
## ⚡ 02. MOTOR DA CASA // FUNCIONALIDADES
 
* **Casas e Moradores:** Quem cria a casa vira o responsável e os outros entram com um código.
* **O Mês Inteiro:** Entradas, contas, dívidas, assinaturas e gastos, sempre organizados por mês.
* **Gastos:** Valor, data em que aconteceu, categoria, forma de pagamento e quem pagou, em `/spendings`.
* **Cartões de Crédito:** Cada lançamento entra na fatura pela data e pelo dia de fechamento. O que é pago a mais vira crédito para a próxima, e assinaturas entram sozinhas no dia da cobrança.
* **Mês Financeiro e Fatura:** O mês é a janela de cada morador, do dia de início até a véspera do próximo. A fatura do mês é a que vence dentro dessa janela, e a fatura em aberto é a do ciclo atual do cartão. O limite utilizado é sempre o de hoje.
* **Pagamento Acima do Registrado:** A diferença vira crédito para a próxima fatura ou quita compras não registradas, sem gerar crédito. Dá para trocar depois.
* **Extrato da Fatura:** Período, vencimento, lançamentos, pagamentos e a conta fechada em centavos inteiros, como `58,98 + 270,56 − 177,38 = 152,16`.
* **Pagamento com Dinheiro Emprestado:** Abate a fatura sem descontar do dinheiro do mês e já cria a dívida com quem emprestou.
* **Histórico Preservado:** Mudar o valor ou o cartão de uma assinatura não altera faturas fechadas, e cartão com histórico é arquivado em vez de excluído.
* **A Receber:** "Quem me deve" e vendas parceladas, visíveis só para quem lançou.
* **Fechamento do Mês:** Em `/settlements`, quanto cada um deveria pagar, quanto pagou e quem acerta com quem.
* **Lembretes:** Um agendador diário manda e-mail antes do vencimento e quando algo atrasa. O que está no cartão é avisado pela fatura.
* **Rateio Proporcional à Renda:**
  1. A renda de cada morador no mês é a **renda fixa** mais os **extras** daquele mês.
  2. A fatia de cada um é `renda da pessoa / renda total da casa`.
  3. Essa fatia é aplicada às **contas compartilhadas**. O que é "só meu" fica de fora.
  4. Os **gastos da casa** entram com quem pagou; no cartão, quem pagou é o dono do cartão. Sem pagador informado, o gasto fica fora da divisão e aparece sinalizado.
  5. As dívidas da casa são divididas na mesma proporção. Dívidas pessoais e empréstimos não entram.
  6. As partes são distribuídas em centavos e sempre somam o total exato.
  7. O resultado vira o status de cada um: **deve à casa**, **a receber** ou **em dia**.
 
---
 
## 🎛️ 03. ACESSO & NAVEGAÇÃO
 
| Ação | Como fazer | O que acontece |
| :--- | :---: | :--- |
| **Consultar as rotas** | Abrir `/docs` | Documentação da API em Swagger |
| **Autenticar** | Login com senha de no mínimo 8 caracteres | Sessão JWT válida por 3 horas |
| **Criar uma casa** | Cadastrar a casa | Quem cria vira o responsável |
| **Entrar em uma casa** | Informar o código da casa | O morador passa a participar da casa |
| **Ver o extrato de uma fatura** | `GET /api/credit-cards/:id/invoices/:month/statement` | Conta completa da fatura do mês |
| **Repassar uma dívida** | `PATCH /api/debts/:id/rollover` | Vai para o mês seguinte uma única vez |
| **Chamar a API pelo navegador** | Usar o front oficial | Outras origens são bloqueadas pelo CORS |
 
---
 
## 🛡️ 04. SEGURANÇA & CUIDADO TÉCNICO
 
1. **Sessão curta:** JWT HS256 com validade de **3 horas**.
2. **Senhas protegidas:** bcrypt, com mínimo de 8 caracteres.
3. **Força bruta:** Limite de tentativas de login e cadastro por IP.
4. **Headers e CORS:** `helmet` ativo e só o front oficial pode chamar a API.
5. **Validação:** Zod em toda entrada, com limite de tamanho nos textos.
6. **Casa isolada:** Toda consulta filtra pela casa do usuário e, no que é pessoal, pelo dono.
7. **Renda reservada:** O fechamento e a lista de moradores não mostram a renda nem o e-mail dos outros.
8. **Sem duplicidade:** Pagamentos aceitam uma chave de envio único, e limite e pagamento são conferidos dentro da mesma transação.
9. **Erros sem surpresa:** Detalhes internos ficam no log; o cliente recebe só uma mensagem amigável.
 
---
 
## 🛠️ 05. ESPECIFICAÇÕES TÉCNICAS // TECH STACK
 
* **Core:** Node.js 20+ + Express 5 + TypeScript 6
* **Banco:** PostgreSQL no Neon, via Prisma 6 (com migrations)
* **Validação:** Zod 4
* **Autenticação & Proteção:** JWT + bcrypt + helmet + express-rate-limit
* **E-mail:** Brevo, com template próprio
* **Documentação:** Swagger em `/docs`
* **Deploy:** Render
 
---
 
## 🔒 06. LICENÇA & DIREITOS AUTORAIS
 
Este código e o projeto estão disponíveis apenas para visualização e avaliação de portfólio. **Todos os direitos são reservados a Pedro Paulo (2026).**
 
Sem autorização prévia e por escrito, **não é permitido**:
 
* Copiar, clonar, espelhar ou redistribuir o código, a arquitetura, os templates ou os assets;
* Modificar ou criar versões derivadas e templates a partir do projeto;
* Publicar ou hospedar o projeto, no todo ou em parte, para uso pessoal ou comercial.
 
**Pull Requests, issues e contribuições externas não são aceitos.**
 
---
 
<div align="center">
 
**Designed & Engineered by Pedro Paulo (Pepe) in Sergipe, Brazil**  
`Feito para nunca mais esquecer um boleto.`
 
[![GitHub](https://img.shields.io/badge/GITHUB-pepepepu-FF3E9A?style=flat-square&logo=github&logoColor=white&labelColor=363636)](https://github.com/pepepepu)
[![LinkedIn](https://img.shields.io/badge/LINKEDIN-pp--oliveira-FF3E9A?style=flat-square&labelColor=363636)](https://www.linkedin.com/in/pp-oliveira/)
[![E-mail](https://img.shields.io/badge/EMAIL-pedropaulo127oliveira%40gmail.com-FF3E9A?style=flat-square&logo=gmail&logoColor=white&labelColor=363636)](mailto:pedropaulo127oliveira@gmail.com)
 
</div>
 
