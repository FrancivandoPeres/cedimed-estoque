import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadScriptEnv } from "./load-env";

/**
 * Salva uma cópia de segurança do banco inteiro.
 *
 *   npm run db:backup
 *   npm run db:backup -- caminho/do/arquivo.json
 *
 * O arquivo guarda só os dados; a estrutura vive nas migrações, no git. Por
 * isso a versão da migração vai anotada dentro dele.
 *
 * O arquivo contém e-mails e senhas em hash: trate como dado pessoal, guarde
 * com acesso restrito e nunca em pasta pública.
 */
const PASTA = "data/backups";

async function main() {
  loadScriptEnv();
  const { db } = await import("../client");
  const { dumpDatabase } = await import("../backup");

  const copia = await dumpDatabase(db);

  const escolhido = process.argv[2];
  const nome =
    escolhido ??
    `${PASTA}/cedimed-${copia.geradoEm.slice(0, 19).replace(/[:T]/g, "-")}.json`;
  /*
   * Só o dono lê. A cópia carrega e-mails e senhas em hash: num servidor
   * compartilhado, permissão padrão deixa o arquivo legível para qualquer
   * conta da máquina. O `chmod` depois da escrita cobre o arquivo que já
   * existia, onde o modo da criação não se aplica.
   *
   * No Windows o Node ignora quase tudo disso — quem manda são as permissões
   * da pasta. Vale para quando a rotina rodar agendada, em Linux.
   */
  mkdirSync(resolve(nome, ".."), { recursive: true, mode: 0o700 });
  writeFileSync(nome, JSON.stringify(copia, null, 2), { mode: 0o600 });
  chmodSync(nome, 0o600);

  let total = 0;
  for (const [tabela, linhas] of Object.entries(copia.tabelas)) {
    if (linhas.length > 0) console.log(`  ${tabela.padEnd(18)} ${linhas.length}`);
    total += linhas.length;
  }

  console.log(`\n${total} linhas salvas em ${nome}`);
  console.log(`Migração: ${copia.migracao ?? "(não registrada)"}`);
  console.log(
    "\nEsta cópia está no mesmo computador que você usa todo dia.\n" +
      "Leve para fora — outro disco ou outra nuvem — senão um defeito leva as duas.",
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Não foi possível salvar:", (error as Error).message);
    process.exit(1);
  });
