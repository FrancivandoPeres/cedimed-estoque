/** Carrega variáveis para scripts de linha de comando (o Next.js faz isso sozinho). */
export function loadScriptEnv() {
  for (const file of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(file);
    } catch {
      // Arquivo ausente: as variáveis podem vir do ambiente.
    }
  }
}
