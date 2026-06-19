import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import workflowRoutes from "./routes/workflows.js";
import requestRoutes from "./routes/requests.js";
import approvalRoutes from "./routes/approvals.js";
import adminRoutes from "./routes/admin.js";

const app = express();
const port = Number(process.env.PORT || 8080);

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "requesthub-backend" });
});

app.use("/auth", authRoutes);
app.use("/users", userRoutes);
app.use("/workflows", workflowRoutes);
app.use("/user/requests", requestRoutes);
app.use("/approvals", approvalRoutes);
app.use("/admin", adminRoutes);

app.use((_req, _res, next) => {
  const error = new Error("Route not found.");
  error.status = 404;
  next(error);
});

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  const message = status === 500 ? "Internal server error." : err.message;
  if (status === 500) console.error(err);
  res.status(status).json({ message });
});

app.listen(port, () => {
  console.log(`RequestHub backend running on http://localhost:${port}`);
});
