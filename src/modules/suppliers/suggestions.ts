import "server-only";
import { asc, desc, or, type SQL, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { suppliers } from "@/db/schema";
import { alphabetical, contains, startsWith } from "@/db/sql";
import { cnpjDigits } from "./cnpj";
import { supplierSearchName } from "./name";

/** Fornecedor já cadastrado, com o que a tela precisa mostrar para escolher. */
export interface SupplierSuggestion {
  id: string;
  cnpj: string;
  name: string;
}

const MAX_SUGGESTIONS = 8;

/**
 * Busca fornecedores pelo nome (sem acento/caixa) ou pelos dígitos do CNPJ —
 * quem está com a nota na mão pode digitar qualquer um dos dois.
 */
export async function suggestSuppliers(term: string): Promise<SupplierSuggestion[]> {
  const key = supplierSearchName(term);
  const digits = cnpjDigits(term);
  if (!key && !digits) return [];

  const conditions: SQL[] = [];
  if (key) conditions.push(contains(suppliers.searchName, key));
  if (digits) conditions.push(contains(suppliers.cnpj, digits));

  return db
    .select({ id: suppliers.id, cnpj: suppliers.cnpj, name: suppliers.name })
    .from(suppliers)
    .where(or(...conditions))
    .orderBy(
      // Quem começa com o que foi digitado aparece primeiro.
      sql`case when ${key ? startsWith(suppliers.searchName, key) : sql`false`} then 0 else 1 end`,
      desc(suppliers.active),
      asc(alphabetical(suppliers.name)),
    )
    .limit(MAX_SUGGESTIONS);
}
