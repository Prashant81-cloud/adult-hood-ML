import type { Request } from "express";
import morgan from "morgan";

morgan.token("redacted-url", (req: Request) => {
  const pathOnly = (req.originalUrl || req.url || "/").split("?")[0] ?? "/";
  return pathOnly
    .replace(/(\/api\/identity\/verify\/)[^/]+/i, "$1[REDACTED]")
    .replace(/(\/documents\/)[A-Za-z0-9_-]+/i, "$1[ID]")
    .replace(/(\/prescriptions\/)[A-Za-z0-9_-]+/i, "$1[ID]");
});

export const requestLogger = morgan(
  ":method :redacted-url :status :res[content-length] - :response-time ms"
);
