/**
 * CNPJ: única regra de formação e conferência do documento do fornecedor.
 *
 *   92665611000177  →  92.665.611/0001-77
 *
 * O banco guarda só os catorze dígitos; a máscara existe para a tela, onde o
 * conferente compara com o que está impresso na nota.
 */

const NAO_DIGITO = /\D/g;
const REPETIDOS = /^(\d)\1{13}$/;

export const CNPJ_LENGTH = 14;

/** Deixa só os números — aceita o que foi digitado com ou sem máscara. */
export function cnpjDigits(value: string): string {
  return value.replace(NAO_DIGITO, "");
}

/** Escreve no formato da nota fiscal; devolve a entrada intacta se não der. */
export function formatCnpj(value: string): string {
  const d = cnpjDigits(value);
  if (d.length !== CNPJ_LENGTH) return value;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/**
 * Dígito verificador: soma ponderada com pesos 2 a 9 da direita para a
 * esquerda, reiniciando em 2 depois do 9.
 */
function checkDigit(base: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = base.length - 1; i >= 0; i--) {
    sum += Number(base[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/**
 * Confere os dois dígitos verificadores. Catorze dígitos repetidos passam na
 * conta e não existem na vida real, então são recusados à parte.
 */
export function isValidCnpj(value: string): boolean {
  const d = cnpjDigits(value);
  if (d.length !== CNPJ_LENGTH) return false;
  if (REPETIDOS.test(d)) return false;
  return checkDigit(d.slice(0, 12)) === Number(d[12]) && checkDigit(d.slice(0, 13)) === Number(d[13]);
}
