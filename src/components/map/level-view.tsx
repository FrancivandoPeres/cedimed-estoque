import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatNumber, plural } from "@/lib/format";
import type { MapLevel } from "@/modules/warehouse/map-types";
import { mapUrl } from "@/modules/warehouse/map-url";
import { EXPIRY_STYLE } from "@/components/inventory/expiry-style";
import { HeldMark } from "./held-mark";
import {
  describePosition,
  isExpiryTone,
  isHeld,
  SLOT_TONE_CLASSES,
  SLOT_TONE_LABEL,
  slotTone,
} from "./slot-state";

/** Zoom no andar: as posições em grade, com ocupação e alerta de cada uma. */
export function LevelView({
  level,
  selectedCode,
  locate = false,
}: {
  level: MapLevel;
  selectedCode?: string;
  /** Destaque animado para a posição encontrada pela pesquisa ou recém-cadastrada. */
  locate?: boolean;
}) {
  return (
    <ul
      className="animate-zoom-in grid grid-cols-2 gap-2 rounded-[var(--radius-panel)] bg-floor-deep p-3 sm:grid-cols-4 sm:gap-3 sm:p-4 2xl:grid-cols-8"
      aria-label="Posições do andar"
    >
      {level.positions.map((position) => {
        const tone = slotTone(position);
        const selected = position.code === selectedCode;
        return (
          <li key={position.id}>
            <Link
              href={mapUrl.position(position.code)}
              scroll={false}
              aria-current={selected ? "location" : undefined}
              aria-label={describePosition(position)}
              className={cn(
                "flex h-full min-h-28 flex-col rounded-[var(--radius-panel)] border bg-surface p-3 transition-[border-color,box-shadow]",
                selected
                  ? "border-ink shadow-[0_0_0_3px_var(--color-signal)]"
                  : "border-line hover:border-steel",
                selected && locate && "animate-locate",
              )}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="font-signage tabular text-2xl font-bold leading-none">
                  P{String(position.number).padStart(2, "0")}
                </span>
                <span className="flex items-center gap-1.5">
                  {isHeld(position) && <HeldMark className="h-4 w-4" />}
                  <span
                    aria-hidden="true"
                    className={cn("h-3 w-6 rounded-[var(--radius-slot)]", SLOT_TONE_CLASSES[tone])}
                  />
                </span>
              </span>
              <span className="tabular mt-1 text-xs text-steel">{position.code}</span>
              {position.sector && (
                <span className="mt-1 block truncate text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  {position.sector}
                </span>
              )}

              <span className="mt-auto pt-3 text-sm">
                {tone === "empty" || tone === "blocked" ? (
                  <span className="text-steel">{SLOT_TONE_LABEL[tone]}</span>
                ) : (
                  <>
                    <span className="block font-semibold text-ink">
                      {plural(position.medicationCount, "medicamento", "medicamentos")}
                    </span>
                    <span className="tabular block text-steel">
                      {formatNumber(position.units)} unidades
                    </span>
                    {isExpiryTone(tone) && (
                      <span
                        className={cn(
                          "mt-1 inline-flex h-5 items-center rounded-full px-2 text-xs font-semibold",
                          EXPIRY_STYLE[tone].fill,
                          EXPIRY_STYLE[tone].onFill,
                        )}
                      >
                        {EXPIRY_STYLE[tone].label}
                      </span>
                    )}
                  </>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
