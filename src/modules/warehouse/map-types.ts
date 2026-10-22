import type { PositionStatus, WarehouseType } from "@/db/schema";
import type { ExpiryState } from "@/modules/inventory/expiry";

/** Estruturas serializáveis do mapa (seguras para componentes cliente). */

export interface OccupancyStats {
  totalPositions: number;
  occupiedPositions: number;
  units: number;
  alerts: number;
}

export interface MapPosition {
  id: string;
  number: number;
  code: string;
  /** Etiqueta escrita pela equipe (ex.: "Analgésicos"); null quando ainda não tem. */
  sector: string | null;
  status: PositionStatus;
  /** Linhas de estoque (lote × posição) com quantidade > 0. */
  itemCount: number;
  medicationCount: number;
  units: number;
  /**
   * Unidades que estão na prateleira mas não podem sair — em quarentena ou
   * bloqueadas. Separado de `units` porque no mapa a cor fala de validade; a
   * retenção precisa de marca própria, senão quem vai buscar só descobre lá.
   */
  heldUnits: number;
  /** Pior situação de validade entre os lotes guardados; null se vazia. */
  expiry: ExpiryState | null;
}

export interface MapLevel {
  id: string;
  number: number;
  positions: MapPosition[];
  stats: OccupancyStats;
}

export interface MapCorridor {
  id: string;
  number: number;
  name: string | null;
  levels: MapLevel[];
  stats: OccupancyStats;
}

export interface WarehouseMap {
  id: string;
  code: string;
  name: string;
  type: WarehouseType;
  /**
   * Prefixo dos códigos de posição (ex.: "RF" em RF-C1-A1-P01); null no
   * estoque principal. Vem no mapa porque a tela que acrescenta corredor
   * mostra o endereço das posições antes de criá-las, e endereço sem o
   * prefixo certo é endereço errado.
   */
  codePrefix: string | null;
  corridors: MapCorridor[];
  stats: OccupancyStats;
}

export function summarize(positions: MapPosition[]): OccupancyStats {
  return positions.reduce<OccupancyStats>(
    (acc, p) => ({
      totalPositions: acc.totalPositions + 1,
      occupiedPositions: acc.occupiedPositions + (p.itemCount > 0 ? 1 : 0),
      units: acc.units + p.units,
      alerts: acc.alerts + (p.itemCount > 0 && p.expiry && p.expiry !== "OK" ? 1 : 0),
    }),
    { totalPositions: 0, occupiedPositions: 0, units: 0, alerts: 0 },
  );
}

export function mergeStats(stats: OccupancyStats[]): OccupancyStats {
  return stats.reduce(
    (acc, s) => ({
      totalPositions: acc.totalPositions + s.totalPositions,
      occupiedPositions: acc.occupiedPositions + s.occupiedPositions,
      units: acc.units + s.units,
      alerts: acc.alerts + s.alerts,
    }),
    { totalPositions: 0, occupiedPositions: 0, units: 0, alerts: 0 },
  );
}
