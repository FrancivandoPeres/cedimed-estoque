"use client";

import { type RefObject, useActionState, useCallback, useEffect, useRef, useState } from "react";
import { CampoSenha } from "@/components/ui/campo-senha";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { janela } from "@/components/ui/janela";
import { type ConfirmarSenhaState, confirmarSenhaAction } from "@/modules/auth/confirmar-senha";

/**
 * Pede a senha de novo antes de uma ação sensível (dar saída, liberar, excluir).
 *
 * É o que protege o celular que passa de mão em mão no galpão: quem pegou o
 * aparelho logado não age em nome de outra pessoa sem saber a senha dela.
 *
 * Quando a confirmação dá certo, a tela de origem envia a ação de novo.
 */
/**
 * Liga uma tela de ação sensível à confirmação de senha. Quando o servidor
 * responde que falta a senha, abre a janela; depois de confirmar, envia o
 * próprio formulário de novo, com os mesmos dados que a pessoa já digitou.
 */
export function useConfirmacaoDeSenha(
  state: { senhaNecessaria?: boolean } | undefined,
  formRef: RefObject<HTMLFormElement | null>,
) {
  const [aberta, setAberta] = useState(false);
  // Resultado novo chegou: se pede a senha, abre a janela. Feito durante a
  // renderização (e não num efeito), como o React recomenda para isto.
  const [visto, setVisto] = useState(state);
  if (state !== visto) {
    setVisto(state);
    if (state?.senhaNecessaria) setAberta(true);
  }

  const confirmado = useCallback(() => {
    setAberta(false);
    formRef.current?.requestSubmit();
  }, [formRef]);

  const fechar = useCallback(() => setAberta(false), []);

  return { aberta, confirmado, fechar };
}

export function ConfirmarSenhaDialog({
  aberta,
  onConfirmado,
  onFechar,
}: {
  aberta: boolean;
  onConfirmado: () => void;
  onFechar: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState<ConfirmarSenhaState, FormData>(
    confirmarSenhaAction,
    undefined,
  );
  // Cada resultado de sucesso é tratado uma vez, mesmo que a janela reabra.
  const tratadoRef = useRef<ConfirmarSenhaState>(undefined);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (aberta && !dialog.open) dialog.showModal();
    if (!aberta && dialog.open) dialog.close();
  }, [aberta]);

  useEffect(() => {
    if (state?.ok && state !== tratadoRef.current) {
      tratadoRef.current = state;
      onConfirmado();
    }
  }, [state, onConfirmado]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="titulo-confirmar-senha"
      onClose={onFechar}
      className={janela("md")}
    >
      <form action={action} className="p-6">
        <h2 id="titulo-confirmar-senha" className="font-signage text-2xl font-bold">
          Confirme sua senha
        </h2>
        <p className="mt-2 text-sm text-steel">
          Por segurança, esta ação precisa da sua senha. Depois de confirmar, ela não é pedida
          de novo por alguns minutos, só neste aparelho.
        </p>

        <div className="mt-5">
          <label htmlFor="senha-confirmacao" className="mb-2 block text-sm font-semibold text-ink">
            Sua senha
          </label>
          <CampoSenha
            id="senha-confirmacao"
            name="senha"
            required
            autoFocus
            autoComplete="current-password"
            aria-invalid={state?.erro ? true : undefined}
            aria-describedby={state?.erro ? "senha-confirmacao-erro" : undefined}
            className={`${inputClasses} w-full`}
          />
        </div>

        {state?.erro && (
          <p id="senha-confirmacao-erro" role="alert" className="mt-3 text-sm text-danger">
            {state.erro}
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onFechar} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Confirmando…" : "Confirmar"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
