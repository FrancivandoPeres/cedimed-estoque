"use client";

import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import {
  type RemoverCorredorState,
  removerCorredorAction,
} from "@/modules/warehouse/actions";

/**
 * Remover um corredor — só da T.I., e só o que nunca foi usado.
 *
 * O botão não é o guarda: quem decide é o servidor, que confere de novo dentro
 * da transação que apaga. Aqui a tela faz outra coisa, igualmente necessária —
 * explica por que não dá, quando não dá. Um corredor que guardou medicamento
 * algum dia fica preso ao histórico, e ler isso escrito evita a pessoa ficar
 * tentando de novo achando que é defeito.
 */
export function RemoveCorridorDialog({
  numero,
  titulo,
  posicoes,
  impedimento,
  renumerados,
}: {
  numero: number;
  titulo: string;
  posicoes: number;
  /** Motivo pelo qual não dá para remover; null quando dá. */
  impedimento: string | null;
  /** Números dos corredores que descem um ao remover este. */
  renumerados: number[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setIsOpen(true);
          dialogRef.current?.showModal();
        }}
      >
        Remover corredor
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby="titulo-remover-corredor"
        onClose={() => setIsOpen(false)}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg rounded-[var(--radius-panel)] border border-line bg-surface p-0 text-left text-ink backdrop:bg-scrim/60"
      >
        {isOpen && (
          <RemoveForm
            numero={numero}
            titulo={titulo}
            posicoes={posicoes}
            impedimento={impedimento}
            renumerados={renumerados}
            onClose={() => dialogRef.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}

function RemoveForm({
  numero,
  titulo,
  posicoes,
  impedimento,
  renumerados,
  onClose,
}: {
  numero: number;
  titulo: string;
  posicoes: number;
  impedimento: string | null;
  renumerados: number[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<RemoverCorredorState, FormData>(
    removerCorredorAction,
    undefined,
  );

  /*
   * Não há nada a fazer no sucesso: a ação redireciona no servidor para o mapa
   * geral, que mostra a confirmação. O estado que chega aqui é só o de recusa.
   */

  return (
    <form action={action} className="flex max-h-[calc(100dvh-2rem)] flex-col">
      <input type="hidden" name="corredor" value={numero} />

      <header className="border-b border-line px-6 pb-4 pt-6">
        <h2 id="titulo-remover-corredor" className="font-signage text-2xl font-bold">
          Remover {titulo.toLowerCase()}
        </h2>
        <p className="mt-1 text-sm text-steel">
          Acesso da T.I. Nem o dono tem esta ação: desfazer estrutura é de quem cuida do sistema.
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {impedimento ? (
          <div className="rounded-[var(--radius-panel)] border border-danger/30 bg-danger-soft px-4 py-3.5 text-sm text-danger">
            <p className="font-semibold">Este corredor não pode ser removido.</p>
            <p className="mt-1">{impedimento}</p>
          </div>
        ) : (
          <>
            <div className="rounded-[var(--radius-panel)] bg-floor-deep px-4 py-3.5 text-sm">
              <p className="text-steel">Vai apagar</p>
              <p className="font-signage tabular mt-0.5 text-2xl font-bold leading-none text-ink">
                {formatNumber(posicoes)} posições
              </p>
              <p className="mt-1.5 text-steel">
                Todas vazias, e nenhuma delas jamais guardou medicamento — por isso esta remoção é
                possível.
              </p>
            </div>

            {/*
              Quem confirma precisa saber que outros corredores mudam de nome
              junto. É a parte da ação que não acontece onde se está olhando.
            */}
            {renumerados.length > 0 ? (
              <div className="mt-4 rounded-[var(--radius-panel)] border border-attention/30 bg-attention-soft px-4 py-3 text-sm text-attention-ink">
                <p className="font-semibold">
                  {renumerados.length === 1
                    ? "Um corredor muda de número"
                    : `${renumerados.length} corredores mudam de número`}
                </p>
                <p className="mt-1">
                  Para a numeração não ficar com buraco, os de cima descem um:{" "}
                  <span className="font-signage tabular font-bold">
                    {renumerados.map((n) => `${n} → ${n - 1}`).join(", ")}
                  </span>
                  . O endereço das posições deles acompanha. É seguro porque nenhum foi usado —
                  não há etiqueta impressa nem movimentação apontando para esses números.
                </p>
              </div>
            ) : (
              <p className="mt-4 rounded-[var(--radius-panel)] border border-attention/30 bg-attention-soft px-4 py-3 text-sm text-attention-ink">
                É o último corredor, então nenhum outro muda de número. O {numero} volta a ficar
                livre para o próximo acrescentado.
              </p>
            )}
          </>
        )}
      </div>

      <footer className="border-t border-line px-6 py-4">
        {state?.error && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            {impedimento ? "Entendi" : "Cancelar"}
          </Button>
          {!impedimento && (
            <Button type="submit" variant="danger" disabled={pending}>
              {pending ? "Removendo…" : `Remover o corredor ${numero}`}
            </Button>
          )}
        </div>
      </footer>
    </form>
  );
}
