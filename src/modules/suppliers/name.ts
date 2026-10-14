/** Nome do fornecedor como ele é guardado e como ele é procurado. */

/** Tira espaços sobrando; o resto da escrita é como veio da nota. */
export function cleanSupplierName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/**
 * Chave de busca: sem acento, sem caixa. Quem está conferindo a nota digita
 * "farmacia" e precisa achar "Farmácia".
 */
export function supplierSearchName(name: string): string {
  return cleanSupplierName(name)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}
