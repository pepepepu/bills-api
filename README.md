<p align="center">
  <img src="docs/banner.png" alt="As contas? Deixa com o bills." width="100%" />
</p>

<h1 align="center">bills. API</h1>

<p align="center">
  <strong>As contas? Deixa com o bills.</strong><br />
  <sub>O motor por trás do bills: faz o rateio da casa, guarda as contas de cada mês e avisa antes do vencimento.</sub>
</p>

<p align="center">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-20+-363636?style=flat-square&logo=nodedotjs&logoColor=5FA04E" />
  <img alt="Express 5" src="https://img.shields.io/badge/Express-5-363636?style=flat-square&logo=express&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-363636?style=flat-square&logo=typescript&logoColor=3178C6" />
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-6-363636?style=flat-square&logo=prisma&logoColor=white" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Neon-363636?style=flat-square&logo=postgresql&logoColor=4169E1" />
  <img alt="Zod" src="https://img.shields.io/badge/Zod-4-363636?style=flat-square&logo=zod&logoColor=3E67B1" />
</p>

---

Esta é a API do **bills**, o app que organiza as finanças de uma casa. A interface está em [bills-web](https://github.com/pepepepu/bills-web).

## O que ela cuida

- **Casas e moradores**: quem cria a casa vira o responsável e os outros entram com um código.
- **O mês inteiro**: entradas, contas, dívidas, assinaturas e compras, sempre organizadas por mês.
- **A receber**: "quem me deve" e vendas parceladas, visíveis só para quem lançou.
- **Fechamento do mês**: quanto cada um deveria pagar, quanto pagou e quem acerta com quem.
- **Lembretes**: um agendador diário manda e-mail antes do vencimento e quando algo atrasa.

## A conta que a planilha errava

O coração do bills é o rateio proporcional à renda:

1. A renda de cada morador no mês é a **renda fixa** mais os **extras** daquele mês.
2. A fatia de cada um é `renda da pessoa / renda total da casa`.
3. Essa fatia é aplicada às **contas compartilhadas**. O que é "só meu" fica de fora.
4. Do valor esperado saem os pagamentos que a pessoa já fez e entram as dívidas individuais.
5. O resultado vira o status de cada um: **deve à casa**, **a receber** ou **em dia**.

## Segurança

| Proteção | Como |
| --- | --- |
| Sessão curta | JWT HS256 com validade de **3 horas** |
| Senhas | bcrypt, mínimo de 8 caracteres |
| Força bruta | Limite de tentativas de login e cadastro por IP |
| Headers e CORS | `helmet` e só o front oficial pode chamar a API |
| Validação | Zod em toda entrada, com limite de tamanho nos textos |
| Isolamento | Toda consulta filtra pela casa do usuário e, no que é pessoal, pelo dono |
| Erros | Detalhes internos ficam no log; o cliente recebe só uma mensagem amigável |

## Arquitetura

Camadas simples e bem separadas: **rotas → controllers → services → Prisma**, com os schemas do Zod validando tudo o que entra e um middleware de JWT na porta.

| | |
| --- | --- |
| Runtime | Node.js + Express 5 + TypeScript |
| Banco | PostgreSQL no Neon, via Prisma (com migrations) |
| Validação | Zod |
| Autenticação | JWT + bcrypt |
| Proteção | helmet + express-rate-limit |
| E-mail | Brevo, com template próprio |
| Documentação | Swagger em `/docs` |
| Hospedagem | Render |

<p align="center"><sub>Feito para nunca mais esquecer um boleto.</sub></p>
