/**
 * Estrutura física dos estoques.
 *
 * Esta é a ÚNICA fonte da quantidade de corredores, andares e posições.
 * O provisionamento (`npm run db:seed`) cria no banco o que estiver faltando
 * e nunca remove nada — posições existentes podem conter estoque.
 *
 * Para ampliar: aumente os números abaixo ou descreva um corredor/andar
 * específico em `corridors` e rode `npm run db:seed` novamente.
 */

import type { WarehouseType } from "@/db/schema";

export interface LevelLayout {
  number: number;
  positions: number;
}

export interface CorridorLayout {
  number: number;
  levels: LevelLayout[];
}

export interface WarehouseLayout {
  code: string;
  name: string;
  type: WarehouseType;
  /** Prefixo dos códigos de posição (ex.: "RF" → RF-C1-A1-P01). Vazio no estoque principal. */
  codePrefix: string | null;
  corridors: CorridorLayout[];
}

/** Gera corredores idênticos: `corridors` × `levels` × `positionsPerLevel`. */
export function uniformCorridors(
  corridors: number,
  levels: number,
  positionsPerLevel: number,
): CorridorLayout[] {
  return Array.from({ length: corridors }, (_, c) => ({
    number: c + 1,
    levels: Array.from({ length: levels }, (_, l) => ({
      number: l + 1,
      positions: positionsPerLevel,
    })),
  }));
}

export const WAREHOUSE_LAYOUTS: WarehouseLayout[] = [
  {
    code: "PRINCIPAL",
    name: "Estoque principal",
    type: "GENERAL",
    codePrefix: null,
    corridors: uniformCorridors(4, 3, 8),
  },
];
