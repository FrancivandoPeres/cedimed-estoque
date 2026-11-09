import { getTableColumns, sql, type Table } from "drizzle-orm";
import type { db as Database } from "./client";
import * as schema from "./schema";

type Db = typeof Database;

/**
 * Cópia de segurança do banco inteiro.
 *
 * O arquivo guarda só os dados. A estrutura — tabelas, índices, chaves — vive
 * nas migrações, que estão no git. Restaurar é sempre: aplicar as migrações
 * até a versão anotada aqui, e então devolver as linhas. Por isso a versão
 * acompanha a cópia: dado da migração 0003 em código que espera a 0005 quebra
 * de um jeito difícil de entender.
 */
export interface DatabaseDump {
  geradoEm: string;
  /** Última migração aplicada quando a cópia foi tirada. */
  migracao: string | null;
  tabelas: Record<string, Record<string, unknown>[]>;
}

/**
 * Ordem de inserção: quem é apontado entra antes de quem aponta. Apagar segue
 * o caminho inverso. Esta lista é a única fonte da ordem — um teste confere
 * que ela cobre todas as tabelas do schema, porque backup que esquece uma
 * tabela só mostra o estrago no dia da restauração.
 */
export const TABLE_ORDER = [
  { nome: "users", tabela: schema.users },
  { nome: "user_permissions", tabela: schema.userPermissions },
  { nome: "access_audit_log", tabela: schema.accessAuditLog },
  { nome: "warehouses", tabela: schema.warehouses },
  { nome: "corridors", tabela: schema.corridors },
  { nome: "levels", tabela: schema.levels },
  { nome: "positions", tabela: schema.positions },
  { nome: "medications", tabela: schema.medications },
  { nome: "suppliers", tabela: schema.suppliers },
  { nome: "invoices", tabela: schema.invoices },
  { nome: "batches", tabela: schema.batches },
  { nome: "stock_items", tabela: schema.stockItems },
  // Pedidos antes das movimentações: a saída de um pedido aponta para ele.
  { nome: "customers", tabela: schema.customers },
  { nome: "orders", tabela: schema.orders },
  { nome: "order_items", tabela: schema.orderItems },
  { nome: "order_events", tabela: schema.orderEvents },
  { nome: "stock_movements", tabela: schema.stockMovements },
  // Depois de warehouses e users, de quem depende; não depende de corridors.
  { nome: "structure_events", tabela: schema.structureEvents },
  { nome: "release_requests", tabela: schema.releaseRequests },
  // Depois de users, de quem depende.
  { nome: "user_notices", tabela: schema.userNotices },
  { nome: "login_attempts", tabela: schema.loginAttempts },
  // Depois de users, de quem depende.
  { nome: "sessions", tabela: schema.sessions },
] as const satisfies readonly { nome: string; tabela: Table }[];

/** Última migração aplicada, para o arquivo saber a que estrutura pertence. */
async function migracaoAtual(database: Db): Promise<string | null> {
  try {
    const resultado = await database.execute(
      sql`select hash from drizzle.__drizzle_migrations order by created_at desc limit 1`,
    );
    const linhas = (resultado as unknown as { rows?: { hash?: string }[] }).rows ?? [];
    return linhas[0]?.hash ?? null;
  } catch {
    // Banco de teste em memória não tem o registro de migrações.
    return null;
  }
}

/** Lê o banco inteiro para a memória, tabela por tabela. */
export async function dumpDatabase(database: Db): Promise<DatabaseDump> {
  const tabelas: DatabaseDump["tabelas"] = {};
  for (const { nome, tabela } of TABLE_ORDER) {
    tabelas[nome] = (await database.select().from(tabela)) as Record<string, unknown>[];
  }
  return {
    geradoEm: new Date().toISOString(),
    migracao: await migracaoAtual(database),
    tabelas,
  };
}

/**
 * Datas viajam como texto no arquivo e precisam voltar a ser datas: o driver
 * recusa string onde espera `Date`. Quais colunas são datas vem do próprio
 * schema, não de uma lista escrita à mão que envelhece.
 */
function reviverDatas(tabela: Table, linhas: Record<string, unknown>[]) {
  const colunas = Object.entries(getTableColumns(tabela))
    .filter(([, coluna]) => coluna.dataType === "date")
    .map(([nome]) => nome);
  if (colunas.length === 0) return linhas;

  return linhas.map((linha) => {
    const copia = { ...linha };
    for (const coluna of colunas) {
      const valor = copia[coluna];
      if (typeof valor === "string") copia[coluna] = new Date(valor);
    }
    return copia;
  });
}

/** Esvazia o banco, do filho para o pai. Não mexe na estrutura. */
export async function wipeDatabase(database: Db): Promise<void> {
  await database.transaction(async (tx) => {
    for (const { tabela } of [...TABLE_ORDER].reverse()) {
      await tx.delete(tabela);
    }
  });
}

async function contarTudo(database: Db) {
  const contagens: Record<string, number> = {};
  for (const { nome, tabela } of TABLE_ORDER) {
    contagens[nome] = await database.$count(tabela);
  }
  return contagens;
}

/**
 * Devolve as linhas ao banco. Recusa banco que ainda tem dados: restauração
 * por cima de estoque em uso apagaria o que está lá. Para substituir de
 * propósito, esvazie antes com `wipeDatabase`.
 */
export async function restoreDatabase(
  database: Db,
  dump: DatabaseDump,
  { force = false }: { force?: boolean } = {},
): Promise<void> {
  if (!force) {
    const contagens = await contarTudo(database);
    const ocupadas = Object.entries(contagens).filter(([, n]) => n > 0);
    if (ocupadas.length > 0) {
      const resumo = ocupadas.map(([nome, n]) => `${nome}=${n}`).join(", ");
      throw new Error(
        `O banco não está vazio (${resumo}). Esvazie antes, ou restaure num banco novo.`,
      );
    }
  }

  await database.transaction(async (tx) => {
    for (const { nome, tabela } of TABLE_ORDER) {
      const linhas = dump.tabelas[nome] ?? [];
      if (linhas.length === 0) continue;
      await tx.insert(tabela).values(reviverDatas(tabela, linhas));
    }
  });
}

export interface VerifyResult {
  ok: boolean;
  tabelas: { nome: string; esperado: number; encontrado: number }[];
  divergencias: { nome: string; esperado: number; encontrado: number }[];
}

/**
 * Confere o que voltou contra o que o arquivo prometia. Sem isto, "restaurou
 * sem erro" é só a ausência de mensagem — não a presença dos dados.
 */
export async function verifyRestore(database: Db, dump: DatabaseDump): Promise<VerifyResult> {
  const contagens = await contarTudo(database);
  const tabelas = TABLE_ORDER.map(({ nome }) => ({
    nome,
    esperado: dump.tabelas[nome]?.length ?? 0,
    encontrado: contagens[nome] ?? 0,
  }));
  const divergencias = tabelas.filter((t) => t.esperado !== t.encontrado);
  return { ok: divergencias.length === 0, tabelas, divergencias };
}
