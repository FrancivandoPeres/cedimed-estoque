"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { FOOTER_BUTTON, type FooterTone } from "@/components/shell/footer-button";
import { BotaoRelatorio } from "@/components/ti/botao-relatorio";
import { inputClasses } from "@/components/ui/field";
import { ACCOUNT_NAME_MAX_LENGTH } from "@/modules/auth/account-name";
import { type ProfileState, saveDisplayName } from "@/modules/auth/actions";
import { DISPLAY_NAME_MAX_LENGTH } from "@/modules/auth/display-name";

/**
 * "Meu perfil": onde a pessoa escolhe como quer aparecer no sistema.
 *
 * Fica no rodapé do menu, ao lado de Sair e do tema, porque é o canto da
 * tela que fala da pessoa — o resto do menu fala do estoque.
 */
export function ProfileButton({
  name,
  accountName,
  email,
  podeExportar = false,
  tone = "rail",
}: {
  /** Já resolvido: o nome escolhido, ou o da conta para quem nunca escolheu. */
  name: string;
  /** O nome de quem responde pela conta — agora editável pela própria pessoa. */
  accountName: string;
  email: string;
  /** Só o dono: o relatório da operação em papel, para levar para fora. */
  podeExportar?: boolean;
  tone?: FooterTone;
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
        className={FOOTER_BUTTON[tone]}
      >
        Meu perfil
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="meu-perfil-titulo"
        onClose={() => setIsOpen(false)}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[var(--radius-panel)] border border-line bg-surface p-0 text-left text-ink backdrop:bg-scrim/60"
      >
        {isOpen && (
          <ProfilePanel
            name={name}
            accountName={accountName}
            email={email}
            podeExportar={podeExportar}
            onClose={() => dialogRef.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}

function ProfilePanel({
  name,
  accountName,
  email,
  podeExportar,
  onClose,
}: {
  name: string;
  accountName: string;
  email: string;
  podeExportar: boolean;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(
    saveDisplayName,
    undefined,
  );

  // Salvou: fecha e o menu já volta com o nome novo.
  useEffect(() => {
    if (state?.saved) onClose();
  }, [state, onClose]);

  // Só faz sentido oferecer a volta para quem está usando outro nome.
  const escolheuOutroNome = name !== accountName;

  return (
    <form action={action} className="flex flex-col">
      <header className="flex items-start justify-between gap-3 border-b border-line px-6 pb-4 pt-6">
        <div>
          <h2 id="meu-perfil-titulo" className="font-signage text-2xl font-bold">
            Meu perfil
          </h2>
          <p className="mt-1 text-sm text-steel">Como você aparece para o resto da equipe.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar meu perfil"
          className="-mr-2 -mt-1 shrink-0 rounded px-2 py-1 text-xl leading-none text-steel hover:bg-floor hover:text-ink"
        >
          ×
        </button>
      </header>

      <div className="space-y-5 px-6 py-5">
        {/*
          O e-mail fica à vista mas fora de alcance: é com ele que se entra no
          sistema, e não existe "esqueci minha senha" aqui. Quem errasse o
          próprio e-mail ficaria trancado para fora até a T.I. abrir o banco.
        */}
        <div className="rounded-[var(--radius-panel)] bg-floor px-3.5 py-3">
          <p className="text-[0.6875rem] font-bold tracking-wide text-steel">E-MAIL DE LOGIN</p>
          <p className="mt-0.5 break-all text-sm font-medium text-ink">{email}</p>
          <p className="mt-1 text-xs text-steel">
            É a chave da sua conta. Só a T.I. troca — fale com ela se estiver errado.
          </p>
        </div>

        {/*
          O relatório mora aqui, e não numa tela própria, porque é do dono e de
          mais ninguém: Meu perfil é o único canto do sistema que já é só dele.
        */}
        {podeExportar && <BotaoRelatorio />}

        <div className="space-y-5 border-t border-line pt-5">
          {/*
            O nome completo vem primeiro porque é o que a conta precisa para
            ficar inteira: é ele que assina cada movimentação, ao lado do
            e-mail. O apelido é preferência, e preferência vem depois do que
            identifica.
          */}
          <div>
            <label htmlFor="nome-do-cadastro" className="mb-2 block text-sm font-semibold text-ink">
              Seu nome completo
            </label>
            <input
              id="nome-do-cadastro"
              name="accountName"
              type="text"
              autoFocus
              required
              defaultValue={accountName}
              maxLength={ACCOUNT_NAME_MAX_LENGTH}
              placeholder="Ex.: Francivando Souza Peres"
              className={`${inputClasses} w-full`}
            />
            <p className="mt-2 text-xs leading-relaxed text-steel">
              É o nome que assina as suas movimentações, ao lado do seu e-mail. Toda troca fica
              registrada na Gestão da T.I.
            </p>
          </div>

          <div>
            <label htmlFor="nome-de-tratamento" className="mb-2 block text-sm font-semibold text-ink">
              Como você quer ser chamado
            </label>
            <input
              id="nome-de-tratamento"
              name="displayName"
              type="text"
              defaultValue={name}
              maxLength={DISPLAY_NAME_MAX_LENGTH}
              placeholder="Ex.: Peres"
              aria-invalid={state?.error ? true : undefined}
              aria-describedby={state?.error ? "perfil-erro" : undefined}
              className={`${inputClasses} w-full`}
            />
            <p className="mt-2 text-xs leading-relaxed text-steel">
              É como a equipe te chama no menu e na saudação.
              {escolheuOutroNome && (
                <>
                  {" "}
                  <button
                    type="submit"
                    name="usarNomeDoCadastro"
                    value="1"
                    disabled={pending}
                    className="text-steel underline underline-offset-2 hover:text-ink"
                  >
                    Voltar a usar o nome completo
                  </button>
                  .
                </>
              )}
            </p>
          </div>

          {state?.error && (
            <p id="perfil-erro" role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="h-11 w-full rounded-[var(--radius-panel)] bg-ink px-4 text-sm font-semibold text-on-ink transition-colors hover:bg-ink-soft disabled:opacity-60"
          >
            {pending ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </div>
    </form>
  );
}
