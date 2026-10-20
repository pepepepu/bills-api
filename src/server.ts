import express from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env.js";
import { router } from "./routes/index.js";
import { swaggerDocument } from "./config/swagger.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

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
