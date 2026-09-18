"use client";

import { useState } from "react";
import { inputClasses } from "@/components/ui/field";
import { plural } from "@/lib/format";
import type { MapCorridor } from "@/modules/warehouse/map-types";

interface Props {
  corridors: MapCorridor[];
  defaultPositionId?: string;
  error?: string;
}

function findPath(corridors: MapCorridor[], positionId?: string) {
  for (const corridor of corridors) {
    for (const level of corridor.levels) {
      if (level.positions.some((p) => p.id === positionId)) {
        return { corridor: corridor.id, level: level.id, position: positionId ?? "" };
      }
    }
  }
  return { corridor: "", level: "", position: "" };
}

/**
 * Seleção da localização em cascata: Corredor → Andar → Posição.
 * O código da posição é mostrado pronto; o usuário nunca o digita.
 */
export function LocationPicker({ corridors, defaultPositionId, error }: Props) {
  const [path, setPath] = useState(() => findPath(corridors, defaultPositionId));

  const corridor = corridors.find((c) => c.id === path.corridor);
  const level = corridor?.levels.find((l) => l.id === path.level);
  const position = level?.positions.find((p) => p.id === path.position);

  const selectClasses = `${inputClasses} disabled:cursor-not-allowed disabled:bg-floor disabled:text-steel`;

  return (
    <fieldset aria-describedby={error ? "positionId-erro" : undefined}>
      <legend className="mb-1.5 text-sm font-semibold text-ink">Localização</legend>
      <input type="hidden" name="positionId" value={path.position} />

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="local-corredor" className="mb-1 block text-xs text-steel">
            Corredor
          </label>
          <select
            id="local-corredor"
            className={selectClasses}
            value={path.corridor}
            aria-invalid={Boolean(error && !path.corridor)}
            onChange={(e) => setPath({ corridor: e.target.value, level: "", position: "" })}
          >
            <option value="">Escolha</option>
            {corridors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name ?? `Corredor ${c.number}`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="local-andar" className="mb-1 block text-xs text-steel">
            Andar
          </label>
          <select
            id="local-andar"
            className={selectClasses}
            value={path.level}
            disabled={!corridor}
            aria-invalid={Boolean(error && corridor && !path.level)}
            onChange={(e) => setPath({ ...path, level: e.target.value, position: "" })}
          >
            <option value="">Escolha</option>
            {corridor?.levels.map((l) => (
              <option key={l.id} value={l.id}>
                Andar {l.number}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="local-posicao" className="mb-1 block text-xs text-steel">
            Posição
          </label>
          <select
            id="local-posicao"
            className={selectClasses}
            value={path.position}
            disabled={!level}
            aria-invalid={Boolean(error && level && !path.position)}
            onChange={(e) => setPath({ ...path, position: e.target.value })}
          >
            <option value="">Escolha</option>
            {level?.positions.map((p) => (
              <option key={p.id} value={p.id} disabled={p.status !== "ACTIVE"}>
                P{String(p.number).padStart(2, "0")}
                {p.sector ? ` — ${p.sector}` : ""}
                {p.status !== "ACTIVE"
                  ? " (bloqueada)"
                  : p.itemCount > 0
                    ? ` (${plural(p.medicationCount, "medicamento", "medicamentos")})`
                    : " (livre)"}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        aria-live="polite"
        className="mt-3 rounded-[var(--radius-panel)] border border-line bg-floor px-4 py-3"
      >
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm text-steel">Código da posição</span>
          <span className="font-signage tabular text-2xl font-bold text-ink">
            {position ? position.code : "—"}
          </span>
        </div>
        {/* Lembra o usuário do que costuma ficar guardado ali. */}
        {position &&
          (position.sector ? (
            <p className="mt-1.5 border-t border-line pt-1.5 text-sm text-ink-soft">
              Esta posição é a de{" "}
              <span className="font-semibold uppercase tracking-wide text-ink">{position.sector}</span>.
            </p>
          ) : (
            <p className="mt-1.5 border-t border-line pt-1.5 text-sm text-steel">
              Esta posição ainda não tem setor definido.
            </p>
          ))}
      </div>

      {error && (
        <p id="positionId-erro" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
