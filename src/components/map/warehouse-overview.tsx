import { cn } from "@/lib/cn";
import type { WarehouseMap } from "@/modules/warehouse/map-types";
import { mapUrl } from "@/modules/warehouse/map-url";
import { CorridorRack } from "./corridor-rack";

/**
 * Planta do estoque: corredores lado a lado, como estantes paralelas.
 *
 * A quantidade de colunas depende da largura disponível para o mapa (container query),
 * não da tela: o mesmo componente funciona no painel e na página do mapa.
 */
export function WarehouseOverview({ map, dense = false }: { map: WarehouseMap; dense?: boolean }) {
  return (
    <div className="@container rounded-[var(--radius-panel)] bg-floor-deep p-3 sm:p-5">
      <div
        className={cn(
          "grid gap-3 @lg:grid-cols-2 @5xl:grid-cols-4 sm:gap-4",
          // No painel (versão compacta) o celular mostra dois corredores por linha.
          dense && "grid-cols-2",
        )}
      >
        {map.corridors.map((corridor) => (
          <CorridorRack
            key={corridor.id}
            corridor={corridor}
            dense={dense}
            href={mapUrl.corridor(corridor.number)}
          />
        ))}
      </div>
    </div>
  );
}
