"use client";

import { avisarQueSalvou } from "@/components/shell/salvo";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import {
  type NovoCorredorState,
  acrescentarCorredorAction,
} from "@/modules/warehouse/actions";
import { buildPositionCode } from "@/modules/warehouse/position-code";
import { janela, JANELA_CONTEUDO_ROLAVEL } from "@/components/ui/janela";

/**
 * Acrescentar um corredor ao galpão — para quando a empresa monta estante nova
 * e o mapa precisa acompanhar no mesmo dia.
 *
 * Não há nada para preencher: o corredor novo sai igual aos que já existem,
 * mesmos andares e mesmas posições. O galpão é feito de estantes iguais, e
 * deixar a tela mudar a medida só abriria caminho para um corredor torto que
 * ninguém endireita depois — isto não tem botão de desfazer.
 *
 * O que a tela faz, então, é mostrar o que vai nascer antes de nascer: o
 * número do corredor, o tamanho e o endereço da primeira e da última posição.
 * Quem confirma já viu o resultado.
 */
export function AddCorridorDialog({
  proximoNumero,
  andares,
  posicoes,
  prefixo,
}: {
  proximoNumero: number;
  /** Formato do último corredor do galpão, só para mostrar: quem decide é o servidor. */
  andares: number;
  posicoes: number;
  prefixo: string | null;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  // Gravando: clicar fora não pode fechar no meio do envio.
  const gravandoRef = useRef(false);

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
        Acrescentar corredor
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby="titulo-novo-corredor"
        onClose={() => setIsOpen(false)}
        // Clique no fundo escuro chega ao próprio <dialog>, não a um filho:
        // isso é o mesmo que Cancelar. Esc já fechava pelo navegador.
        onClick={(e) => {
          if (e.target === e.currentTarget && !gravandoRef.current) {
            dialogRef.current?.close();
          }
        }}
        className={janela("lg")}
      >
        {isOpen && (
          <CorridorForm
            proximoNumero={proximoNumero}
            andares={andares}
            posicoes={posicoes}
            prefixo={prefixo}
            gravandoRef={gravandoRef}
            onClose={() => dialogRef.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}

function CorridorForm({
  proximoNumero,
  andares,
  posicoes,
  prefixo,
  gravandoRef,
  onClose,
}: {
  proximoNumero: number;
  andares: number;
  posicoes: number;
  prefixo: string | null;
  gravandoRef: { current: boolean };
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<NovoCorredorState, FormData>(
    acrescentarCorredorAction,
    undefined,
  );

  useEffect(() => {
    gravandoRef.current = pending;
  }, [pending, gravandoRef]);

  // Criou: fecha, e o mapa atrás já volta com o corredor novo desenhado.
  useEffect(() => {
    if (state?.criado) {
      avisarQueSalvou(`Corredor ${proximoNumero} criado.`);
      onClose();
    }
  }, [state, onClose]);

  const primeira = buildPositionCode({ corridor: proximoNumero, level: 1, position: 1 }, prefixo);
  const ultima = buildPositionCode(
    { corridor: proximoNumero, level: andares, position: posicoes },
    prefixo,
  );

  return (
    <form action={action} className={`flex ${JANELA_CONTEUDO_ROLAVEL} flex-col`}>
      <header className="border-b border-line px-6 pb-4 pt-6">
        <h2 id="titulo-novo-corredor" className="font-signage text-2xl font-bold">
          Acrescentar corredor
        </h2>
        <p className="mt-1 text-sm text-steel">
          Entra no mapa como{" "}
          <span className="font-semibold text-ink">Corredor {proximoNumero}</span>, depois do
          último e igual aos outros. O número é do sistema: assim o endereço de cada posição
          nunca repete.
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <div className="rounded-[var(--radius-panel)] bg-floor-deep px-4 py-3.5 text-sm">
          <p className="text-steel">Vai criar</p>
          <p className="font-signage tabular mt-0.5 text-2xl font-bold leading-none text-ink">
            {formatNumber(andares * posicoes)} posições novas
          </p>
          <p className="tabular mt-1.5 text-steel">
            {andares} {andares === 1 ? "andar" : "andares"} × {posicoes}{" "}
            {posicoes === 1 ? "posição" : "posições"}, de{" "}
            <span className="font-signage font-bold text-ink">{primeira}</span> a{" "}
            <span className="font-signage font-bold text-ink">{ultima}</span>, todas vazias.
          </p>
          <p className="mt-2 border-t border-line/70 pt-2 text-steel">
            Mesmo tamanho dos corredores que já existem. Não há o que escolher.
          </p>
        </div>

        {/*
          O aviso é o ponto, não enfeite: quem acrescenta é gerente, CEO ou
          T.I., e só a T.I. consegue tirar depois — no banco, porque posição
          pode ter medicamento guardado e seu código já saiu impresso em
          etiqueta.
        */}
        <p className="mt-4 rounded-[var(--radius-panel)] border border-attention/30 bg-attention-soft px-4 py-3 text-sm text-attention-ink">
          <span className="font-semibold">Isto não tem desfazer.</span> Corredor acrescentado não se
          remove pela tela, nem por quem o criou. Para tirar, só a T.I., direto no banco.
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
            Cancelar
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Acrescentando…" : `Acrescentar o corredor ${proximoNumero}`}
          </Button>
        </div>
      </footer>
    </form>
  );
}
