"use client";

import { avisarQueSalvou } from "@/components/shell/salvo";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  type LimparHistoricoState,
  limparHistoricoAction,
} from "@/modules/access/actions";
import { formatNumber, plural } from "@/lib/format";
import { janela } from "@/components/ui/janela";

/**
 * Limpar a tela do Histórico dos Nomes.
 *
 * A confirmação existe para dizer o que o botão faz de verdade — e o que ele
 * não faz. "Limpar" costuma significar "apagar", e aqui não significa: as
 * trocas continuam gravadas e voltam em "ver tudo". Quem clica precisa saber
 * disso antes, não depois, senão guarda a impressão errada do próprio sistema
 * — e passa a confiar menos nele do que deveria.
 */
export function LimparHistorico({ quantidade }: { quantidade: number }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState(false);

  if (quantidade === 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAberto(true);
          dialogRef.current?.showModal();
        }}
        className="inline-flex min-h-11 items-center rounded-[var(--radius-panel)] border border-line px-2.5 py-1 text-xs font-semibold lg:min-h-0 text-ink transition-colors hover:border-steel hover:bg-floor"
      >
        Limpar tela
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="limpar-historico"
        onClose={() => setAberto(false)}
        className={janela("md")}
      >
        {aberto && (
          <Formulario quantidade={quantidade} onClose={() => dialogRef.current?.close()} />
        )}
      </dialog>
    </>
  );
}

function Formulario({ quantidade, onClose }: { quantidade: number; onClose: () => void }) {
  const [state, action, pending] = useActionState<LimparHistoricoState, FormData>(
    limparHistoricoAction,
    undefined,
  );

  useEffect(() => {
    if (state?.ocultadas !== undefined) {
      avisarQueSalvou("Tela limpa.");
      onClose();
    }
  }, [state, onClose]);

  return (
    <form action={action} className="flex flex-col">
      <header className="border-b border-line px-6 pb-4 pt-6">
        <h2 id="limpar-historico" className="font-signage text-2xl font-bold">
          Limpar a tela?
        </h2>
      </header>

      <div className="px-6 py-5">
        <p className="leading-relaxed text-ink-soft">
          {plural(quantidade, "troca de nome sai", "trocas de nome saem")} desta tela.
        </p>

        {/*
          O ponto da caixa: separar o que some do que se perde. Sem isto, a
          T.I. ficaria com a impressão de ter apagado o registro — e um
          registro que se acredita apagável deixa de ser consultado.
        */}
        <div className="mt-4 rounded-[var(--radius-panel)] bg-floor-deep px-4 py-3.5 text-sm">
          <p className="font-semibold text-ink">Nada é apagado.</p>
          <p className="mt-1 text-steel">
            As {formatNumber(quantidade)} linhas continuam gravadas no banco e voltam a aparecer
            em <span className="font-semibold text-ink">ver tudo</span>. O que fica guardado aqui
            é prova, e prova não se apaga.
          </p>
        </div>

        <p className="mt-4 text-sm text-steel">
          A limpeza vira um cartão nesta tela, com o seu nome e a hora. Quem olhar depois vai
          saber que ela aconteceu.
        </p>
      </div>

      <footer className="border-t border-line px-6 py-4">
        {state?.error && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            Deixar como está
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Limpando…" : "Limpar a tela"}
          </Button>
        </div>
      </footer>
    </form>
  );
}
