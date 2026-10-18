import { type AnyColumn, type Column, ilike, type SQL, sql } from "drizzle-orm";

/**
 * Trechos de SQL que dependem do banco, num lugar só.
 *
 * O Postgres diferencia maiúsculas de minúsculas no `like` e não tem o
 * `collate nocase` do SQLite: a busca usa `ilike` e a ordenação usa `lower()`.
 */

/**
 * Escapa `%`, `_` e `\` para que o termo digitado seja procurado literalmente.
 * A barra invertida já é o escape padrão do `like` no Postgres — não é preciso
 * declarar `escape`.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Contém o termo, ignorando maiúsculas/minúsculas. */
export function contains(column: Column, term: string): SQL {
  return ilike(column, `%${escapeLike(term)}%`);
}

/** Começa com o termo, ignorando maiúsculas/minúsculas. */
export function startsWith(column: Column, term: string): SQL {
  return ilike(column, `${escapeLike(term)}%`);
}

/** Chave de ordenação alfabética que ignora maiúsculas/minúsculas. */
export function alphabetical(column: AnyColumn): SQL {
  return sql`lower(${column})`;
}

/**
 * O nome pelo qual a pessoa é chamada no sistema: o que ela escolheu, ou o
 * nome da conta para quem nunca escolheu. É a versão em SQL do
 * `treatmentName` de modules/auth/display-name.ts — as duas precisam
 * concordar, senão a mesma pessoa apareceria com dois nomes dependendo da
 * tela.
 */
export function treatmentNameSql(name: AnyColumn, displayName: AnyColumn): SQL<string> {
  return sql<string>`coalesce(${displayName}, ${name})`;
}
