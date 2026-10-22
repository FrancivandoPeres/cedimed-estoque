/**
 * Estrutura física dos estoques, como o sistema a monta do zero.
 *
 * Este arquivo descreve o galpão de partida, não o galpão de hoje: desde que a
 * tela do mapa acrescenta corredor (`structure:extend`, ver
 * modules/warehouse/expansion.ts), o banco é que sabe quantos existem. Para
 * saber o galpão de verdade, consulte o banco — ou o mapa.
 *
 * O provisionamento (`npm run db:seed`) cria no banco o que estiver faltando e
 * nunca remove nada, então rodá-lo de novo não apaga corredor acrescentado
 * pela tela, nem posição com estoque dentro.
 *
 * Para ampliar: o caminho normal é a própria tela do mapa. Mexer aqui é para
 * mudar o ponto de partida de um banco novo.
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
