import { existsSync, mkdirSync } from "node:fs";

/** Carrega variáveis para scripts de linha de comando (o Next.js faz isso sozinho). */
export function loadScriptEnv() {
  for (const file of [".env.local", ".env"]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
  const url = process.env.DATABASE_URL ?? "file:./data/cedimed.db";
  if (url.startsWith("file:./data/")) mkdirSync("data", { recursive: true });
}
