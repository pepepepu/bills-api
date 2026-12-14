import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env.js";
import { router } from "./routes/index.js";
import { swaggerDocument } from "./config/swagger.js";

const app = express();

// O Render fica na frente como proxy: sem isso todo mundo teria o mesmo IP no rate limit.
app.set("trust proxy", 1);

app.use(
  cors({
    origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()),
  }),
);
app.use(express.json({ limit: "100kb" }));

// Antes do helmet: a CSP dele bloquearia a interface do Swagger.
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

app.use(helmet());

/** Freia força bruta de senha: 10 tentativas a cada 15 min por IP. */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Muitas tentativas. Tente de novo em alguns minutos." },
});
app.use(["/api/members/login", "/api/members/register"], authLimiter);

app.use("/api", router);

app.get("/health", (req, res) => {
  return res.status(200).json({ status: "ok" });
});

app.listen(env.PORT, () => {
  console.log(`Servidor Bills rodando na porta ${env.PORT}`);
  console.log(
    `Documentação Swagger disponível em http://localhost:${env.PORT}/docs`,
  );
});
