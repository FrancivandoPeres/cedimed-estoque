import Link from "next/link";
import { plural } from "@/lib/format";
import type { WarehouseMap } from "@/modules/warehouse/map-types";
import { mapUrl } from "@/modules/warehouse/map-url";
import { CorridorRack } from "./corridor-rack";

/**
 * Planta do estoque: corredores lado a lado, como estantes paralelas.
 *
 * A grade para em 4 colunas e quebra linha — nunca 5 ou 6 encostados. Com 6
 * corredores saem 4 em cima e 2 embaixo, na mesma largura de prateleira: é o
 * que deixa o olho comparar estante com estante sem recontar, e o que evita
 * errar o corredor na hora de ir buscar.
 *
 * Abaixo de 4 colunas quem manda é a largura disponível para o mapa (container
 * query), não a da tela: o mesmo componente serve o painel e a página do mapa.
 */
export function WarehouseOverview({
  map,
  dense = false,
  limite,
}: {
  map: WarehouseMap;
  dense?: boolean;
  /**
   * Quantos corredores mostrar, no máximo. O painel usa 4 — uma linha cheia,
   * do tamanho que o painel foi desenhado. Passar do que cabe ali apertaria
   * tudo o que está em volta para mostrar prateleira pequena demais para se
   * ler; quando o galpão cresce, o lugar de ver o mapa inteiro é o mapa.
   */
  limite?: number;
}) {
  const mostrados = limite ? map.corridors.slice(0, limite) : map.corridors;
  const escondidos = map.corridors.length - mostrados.length;

  return (
    <div className="@container rounded-[var(--radius-panel)] bg-floor-deep p-3 sm:p-5">
      {/*
        No celular, um corredor por linha — também no painel. Dois lado a lado
        (como era a versão compacta) deixavam oito posições em meia tela: cada
        uma virava um tracinho de 10px e os cadeados se encavalavam. Quem manda
        nas colunas é a largura do mapa (container query), não a da tela.
      */}
      <div className="grid gap-3 @lg:grid-cols-2 @5xl:grid-cols-4 sm:gap-4">
        {mostrados.map((corridor) => (
          <CorridorRack
            key={corridor.id}
            corridor={corridor}
            dense={dense}
            href={mapUrl.corridor(corridor.number)}
          />
        ))}
      </div>

      {escondidos > 0 && (
        <Link
          href={mapUrl.overview()}
          className="mt-3 block rounded-[var(--radius-slot)] bg-surface px-3 py-2.5 text-center text-sm font-semibold text-ink hover:bg-signal-soft sm:mt-4"
        >
          + {plural(escondidos, "corredor", "corredores")} — ver o galpão todo no mapa
        </Link>
      )}
    </div>
  );
}
