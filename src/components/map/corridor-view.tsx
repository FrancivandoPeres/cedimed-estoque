import Link from "next/link";
import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import type { MapCorridor } from "@/modules/warehouse/map-types";
import { mapUrl } from "@/modules/warehouse/map-url";
import { SectorLabelsDialog } from "./sector-labels-dialog";
import { HeldMark } from "./held-mark";
import { describePosition, isHeld, SLOT_TONE_CLASSES, SLOT_TONE_TEXT, slotTone } from "./slot-state";

/**
 * Zoom no corredor: a estante em escala ampliada. Cada andar abre o seu zoom;
 * cada posição já leva direto ao detalhamento.
 */
export function CorridorView({
  corridor,
  canEditSectors,
}: {
  corridor: MapCorridor;
  canEditSectors: boolean;
}) {
  const levelsTopDown = [...corridor.levels].sort((a, b) => b.number - a.number);

  return (
    <div className="animate-zoom-in rounded-[var(--radius-panel)] bg-floor-deep p-3 sm:p-6">
      <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-3 sm:p-6">
        <div className="border-x-[8px] border-steel/80 px-2 sm:px-4">
          {levelsTopDown.map((level) => {
            const levelHasSectors = level.positions.some((position) => position.sector);
            return (
              <div key={level.id} className="border-b-[8px] border-steel/80 pb-3 pt-5">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <Link
                    href={mapUrl.level(corridor.number, level.number)}
                    className="font-signage text-lg font-bold text-ink underline-offset-4 hover:underline"
                  >
                    Andar {level.number}
                  </Link>
                  <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
                    <p className="tabular text-sm text-steel">
                      {level.stats.occupiedPositions} de {level.stats.totalPositions} ocupadas,{" "}
                      {formatNumber(level.stats.units)} unidades
                    </p>
                    {canEditSectors && (
                      <SectorLabelsDialog level={level} corridorNumber={corridor.number} />
                    )}
                  </div>
                </div>
                <ul
                  className="grid grid-cols-4 gap-1.5 sm:gap-2 md:grid-cols-[repeat(var(--cols),minmax(0,1fr))]"
                  style={{ "--cols": level.positions.length } as CSSProperties}
                >
                  {level.positions.map((position) => {
                    const tone = slotTone(position);
                    const filled = tone !== "empty" && tone !== "blocked";
                    return (
                      <li key={position.id}>
                        <Link
                          href={mapUrl.position(position.code)}
                          title={describePosition(position)}
                          className={cn(
                            "relative flex h-[4.5rem] flex-col items-center justify-center rounded-[var(--radius-slot)] text-xs font-semibold transition-shadow hover:shadow-[0_0_0_3px_var(--color-signal)] sm:h-20",
                            SLOT_TONE_CLASSES[tone],
                            SLOT_TONE_TEXT[tone],
                          )}
                        >
                          {isHeld(position) && (
                            <HeldMark className="absolute right-1 top-1 h-4 w-4" />
                          )}
                          <span className="tabular">P{String(position.number).padStart(2, "0")}</span>
                          {filled && (
                            <span className="tabular font-normal opacity-90">{position.units} un</span>
                          )}
                          <span className="sr-only">{describePosition(position)}</span>
                        </Link>
                        {/*
                          Etiqueta da prateleira: o que fica guardado ali. Fica fora da
                          posição, sobre o fundo neutro — em cima da cor da validade o
                          nome do setor sumia.
                        */}
                        {levelHasSectors && (
                          <p
                            title={position.sector ?? undefined}
                            className="mt-1 truncate text-center text-[0.7rem] font-bold uppercase leading-tight tracking-wide text-ink-soft"
                          >
                            {position.sector ?? "\u00a0"}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
