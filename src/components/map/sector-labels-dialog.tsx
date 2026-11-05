"use client";

import { avisarQueSalvou } from "@/components/shell/salvo";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import type { MapLevel } from "@/modules/warehouse/map-types";
import { type SaveSectorsState, savePositionSectorsAction } from "@/modules/warehouse/actions";
import { SECTOR_MAX_LENGTH } from "@/modules/warehouse/position-sector";
import { janela, JANELA_CONTEUDO_ROLAVEL } from "@/components/ui/janela";

/**
 * Nomear os setores de um andar inteiro de uma vez — é assim que a equipe
 * registra no sistema o que já está guardado nas prateleiras.
 */
export function SectorLabelsDialog({
  level,
  corridorNumber,
}: {
  level: MapLevel;
  corridorNumber: number;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          dialogRef.current?.showModal();
        }}
        className="text-sm font-semibold text-ink underline-offset-4 hover:underline"
      >
        Nomear setores
        <span className="sr-only">
          {" "}
          do andar {level.number} do corredor {corridorNumber}
        </span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`setores-${level.id}`}
        onClose={() => setIsOpen(false)}
        className={janela("2xl")}
      >
        {isOpen && (
          <SectorForm
            level={level}
            corridorNumber={corridorNumber}
            onClose={() => dialogRef.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}

function SectorForm({
  level,
  corridorNumber,
  onClose,
}: {
  level: MapLevel;
  corridorNumber: number;
  onClose: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(level.positions.map((p) => [p.id, p.sector ?? ""])),
  );
  const [state, action, pending] = useActionState<SaveSectorsState, FormData>(
    savePositionSectorsAction,
    undefined,
  );

  // Salvou: fecha e a página já volta com as etiquetas novas.
  useEffect(() => {
    if (state?.saved !== undefined) {
      avisarQueSalvou("Nomes dos setores salvos.");
      onClose();
    }
  }, [state, onClose]);

  const payload = JSON.stringify(
    level.positions.map((p) => ({ positionId: p.id, sector: values[p.id] ?? "" })),
  );

  return (
    <form action={action} className={`flex ${JANELA_CONTEUDO_ROLAVEL} flex-col`}>
      <input type="hidden" name="sectors" value={payload} />

      <header className="border-b border-line px-6 pb-4 pt-6">
        <h2 id={`setores-${level.id}`} className="font-signage text-2xl font-bold">
          Setores do Andar {level.number}
        </h2>
        <p className="mt-1 text-sm text-steel">
          Corredor {corridorNumber}. Escreva o que fica guardado em cada posição, como na etiqueta da
          prateleira. Deixe em branco para tirar a etiqueta.
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        <ul className="space-y-2.5">
          {level.positions.map((position) => (
            <li key={position.id} className="flex items-center gap-3">
              <label
                htmlFor={`setor-${position.id}`}
                className="font-signage tabular w-24 shrink-0 font-bold"
              >
                {position.code.split("-").at(-1)}
                <span className="tabular block text-xs font-normal text-steel">{position.code}</span>
              </label>
              <input
                id={`setor-${position.id}`}
                type="text"
                maxLength={SECTOR_MAX_LENGTH}
                placeholder="Ex.: Analgésicos"
                value={values[position.id] ?? ""}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, [position.id]: e.target.value }))
                }
                className={inputClasses}
              />
            </li>
          ))}
        </ul>
      </div>

      <footer className="border-t border-line px-6 py-4">
        {state?.error && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Salvando…" : "Salvar setores"}
          </Button>
        </div>
      </footer>
    </form>
  );
}
