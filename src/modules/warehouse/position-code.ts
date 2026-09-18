/**
 * Código de posição: única regra de formação do endereço físico.
 *
 *   C3-A2-P07  →  Corredor 3, Andar 2, Posição 07
 *   RF-C1-A1-P01  →  mesmo formato em um estoque com prefixo "RF"
 */

export interface PositionAddress {
  corridor: number;
  level: number;
  position: number;
}

const CODE_PATTERN = /^(?:([A-Z0-9]+)-)?C(\d+)-A(\d+)-P(\d{2,})$/;

function assertPositiveInteger(value: number, label: string) {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${label} deve ser um inteiro maior que zero (recebido: ${value}).`);
  }
}

export function formatPositionLabel(position: number): string {
  assertPositiveInteger(position, "Posição");
  return `P${String(position).padStart(2, "0")}`;
}

export function buildPositionCode(address: PositionAddress, prefix?: string | null): string {
  assertPositiveInteger(address.corridor, "Corredor");
  assertPositiveInteger(address.level, "Andar");
  const base = `C${address.corridor}-A${address.level}-${formatPositionLabel(address.position)}`;
  return prefix ? `${prefix.toUpperCase()}-${base}` : base;
}

export function parsePositionCode(
  code: string,
): (PositionAddress & { prefix: string | null }) | null {
  const match = CODE_PATTERN.exec(code.trim().toUpperCase());
  if (!match) return null;
  const [, prefix, corridor, level, position] = match;
  const address = {
    prefix: prefix ?? null,
    corridor: Number(corridor),
    level: Number(level),
    position: Number(position),
  };
  if (address.corridor < 1 || address.level < 1 || address.position < 1) return null;
  return address;
}
