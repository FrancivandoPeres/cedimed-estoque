import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import type { MapCorridor } from "@/modules/warehouse/map-types";
import { HeldMark } from "./held-mark";
import { describePosition, isHeld, SLOT_TONE_CLASSES, slotTone } from "./slot-state";

/**
 * Corredor desenhado como a elevação frontal de uma estante:
 * montantes laterais, andares empilhados (o mais alto em cima) e as posições de cada andar.
 */
export function CorridorRack({
  corridor,
  dense = false,
  href,
}: {
  corridor: MapCorridor;
  dense?: boolean;
  /** Quando definido, o corredor inteiro é um link para o seu nível de zoom. */
  href?: string;
}) {
  const { stats } = corridor;
  const levelsTopDown = [...corridor.levels].sort((a, b) => b.number - a.number);
  const title = corridor.name ?? `Corredor ${corridor.number}`;

  const content = (
    <>
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pb-2 pt-3 sm:px-5">
        <h3 id={`corredor-${corridor.id}`} className="font-signage text-xl font-bold">
          {title}
        </h3>
        <p className="tabular text-sm text-steel">
          <span className="font-semibold text-ink">{stats.occupiedPositions}</span>
          {/* Em dois corredores por linha (celular), o texto curto evita quebra feia. */}
          <span className={dense ? "sm:hidden" : "hidden"}>/{stats.totalPositions} ocupadas</span>
          <span className={dense ? "hidden sm:inline" : "inline"}> de {stats.totalPositions} posições ocupadas</span>
        </p>
      </header>

      <div className="px-3 pb-4 sm:px-4">
        {/* Montantes da estante */}
        <div className="border-x-[5px] border-steel/80 px-2 sm:px-3">
          {levelsTopDown.map((level) => (
            <div key={level.id} className="border-b-[5px] border-steel/80 pb-1.5 pt-2.5">
              <div className="flex items-center gap-2 sm:gap-3">
                <span
                  className="tabular w-7 shrink-0 text-xs font-semibold text-steel"
                  title={`Andar ${level.number}`}
                >
                  A{level.number}
                </span>
                <ul
                  aria-label={`Andar ${level.number}: ${level.stats.occupiedPositions} de ${level.stats.totalPositions} posições ocupadas`}
                  className="grid flex-1 gap-1 sm:gap-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(level.positions.length, 1)}, minmax(0, 1fr))`,
                  }}
                >
                  {level.positions.map((position) => {
                    const description = describePosition(position);
                    return (
                      <li
                        key={position.id}
                        title={description}
                        className={cn(
                          "relative rounded-[var(--radius-slot)]",
                          dense ? "h-5 sm:h-6" : "h-7 sm:h-9",
                          SLOT_TONE_CLASSES[slotTone(position)],
                        )}
                      >
                        {isHeld(position) && (
                          <HeldMark
                            className={cn(
                              "absolute -right-0.5 -top-0.5",
                              dense ? "h-2.5 w-2.5" : "h-3.5 w-3.5",
                            )}
                          />
                        )}
                        <span className="sr-only">{description}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          ))}
        </div>

        <dl className="tabular mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex gap-1.5">
            <dt className="text-steel">Unidades</dt>
            <dd className="font-semibold">{formatNumber(stats.units)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-steel">
              <span className={dense ? "sm:hidden" : "hidden"}>Alertas</span>
              <span className={dense ? "hidden sm:inline" : "inline"}>Posições com alerta de validade</span>
            </dt>
            <dd className={cn("font-semibold", stats.alerts > 0 && "text-warning-ink")}>
              {stats.alerts}
            </dd>
          </div>
        </dl>
      </div>
    </>
  );

  const frame = "block rounded-[var(--radius-panel)] border border-line bg-surface";

  if (href) {
    return (
      <Link
        href={href}
        aria-label={`Abrir ${title}: ${stats.occupiedPositions} de ${stats.totalPositions} posições ocupadas`}
        className={cn(
          frame,
          "group transition-[border-color,box-shadow] hover:border-ink hover:shadow-[0_0_0_3px_var(--color-signal)]",
        )}
      >
        {content}
      </Link>
    );
  }

  return (
    <section aria-labelledby={`corredor-${corridor.id}`} className={frame}>
      {content}
    </section>
  );
}
