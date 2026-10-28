import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      /*
       * `server-only` existe em duas versões dentro do próprio pacote: uma que
       * lança ao ser importada, e `empty.js`, que não faz nada. O Next escolhe
       * a vazia no servidor, pela condição `react-server`.
       *
       * O teste roda em Node puro, onde essa condição não vale, e por isso
       * caía na versão que lança — deixando fora de alcance todo módulo
       * marcado com `import "server-only"`: as consultas do estoque, da
       * auditoria, da linha do tempo. Nenhuma tinha teste, e não era escolha,
       * era impedimento.
       *
       * Apontar para o mesmo `empty.js` que o Next usa resolve sem afrouxar
       * nada: o que o `server-only` protege é o código chegar ao navegador do
       * usuário, e teste não é navegador. A proteção de verdade continua no
       * `next build`, que é quem monta o pacote enviado ao cliente.
       */
      "server-only": fileURLToPath(
        new URL("./node_modules/server-only/empty.js", import.meta.url),
      ),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    /*
     * Endereço de banco que não existe, de propósito.
     *
     * `db/client` monta o pool ao ser carregado e exige a variável; o pool,
     * porém, só abre conexão na primeira consulta. Os testes passam o próprio
     * banco (PGlite), então esta conexão nunca é usada.
     *
     * O endereço é inválido para o caso de alguém esquecer de passar o banco
     * num teste novo: aí ele falha na hora, barulhento, em vez de encontrar
     * silenciosamente o Supabase de produção que mora no .env.local. Definido
     * aqui também para sobrepor qualquer DATABASE_URL de verdade que esteja no
     * ambiente de quem roda os testes.
     */
    env: { DATABASE_URL: "postgres://teste:teste@127.0.0.1:1/banco-que-nao-existe" },
    // Subir o Postgres em processo (PGlite) leva alguns segundos na primeira vez.
    hookTimeout: 30_000,
    testTimeout: 30_000,
    /*
     * Teto de processos em paralelo.
     *
     * Sem teto, o Vitest abre um processo por arquivo de teste — hoje são 34 —
     * e cada um sobe o seu próprio Postgres. A máquina não tem fôlego para
     * tantos ao mesmo tempo: a subida do banco passa dos 30 segundos e a
     * preparação do teste falha por tempo, sem nada de errado no código.
     *
     * O pior desse defeito não é falhar, é falhar às vezes: quem vê vermelho
     * que some ao rodar de novo aprende a desconfiar da suíte, e no dia em que
     * a falha for de verdade ela vai ser tratada como mais uma dessas.
     *
     * Quatro é mais rápido do que sem teto (99s contra 139s), porque disputar
     * processador custa mais do que esperar a vez.
     */
    maxWorkers: 4,
  },
});
