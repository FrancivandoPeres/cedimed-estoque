import { INVENTORY_RULES } from "@/modules/inventory/inventory-rules";

/** Nome como será exibido: sem espaços sobrando. */
export function cleanMedicationName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/**
 * Chave de comparação do produto: sem acentos, minúsculas e espaços únicos.
 * "Paracetamol  500MG" e "paracetamol 500mg" são o mesmo produto.
 * Espaço entre número e unidade é ignorado ("500 mg" = "500mg").
 */
export function medicationSearchName(name: string): string {
  return cleanMedicationName(name)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/(\d)\s+(?=[a-z])/g, "$1");
}

const { prefix, minDigits } = INVENTORY_RULES.medicationCode;
const CODE_PATTERN = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&")}(\\d+)$`);

/** Próximo código na sequência (MED-05 depois de MED-04), a partir dos códigos existentes. */
export function nextMedicationCode(existingCodes: string[]): string {
  const highest = existingCodes.reduce((max, code) => {
    const match = CODE_PATTERN.exec(code);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `${prefix}${String(highest + 1).padStart(minDigits, "0")}`;
}
