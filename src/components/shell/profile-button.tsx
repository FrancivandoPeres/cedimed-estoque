"use client";

import { avisarQueSalvou, vibrarQueSalvou } from "@/components/shell/salvo";
import { useActionState, useEffect, useRef, useState } from "react";
import { FOOTER_BUTTON, type FooterTone } from "@/components/shell/footer-button";
import { BotaoRelatorio } from "@/components/ti/botao-relatorio";
import { CampoSenha } from "@/components/ui/campo-senha";
import { inputClasses } from "@/components/ui/field";
import { SENHA_MAX, SENHA_MIN } from "@/modules/access/credenciais";
import { ACCOUNT_NAME_MAX_LENGTH } from "@/modules/auth/account-name";
import {
  type ProfileState,
  saveDisplayName,
  type TrocaDeSenhaState,
  trocarMinhaSenhaAction,
} from "@/modules/auth/actions";
import { DISPLAY_NAME_MAX_LENGTH } from "@/modules/auth/display-name";
import { JANELA_CONTEUDO_ROLAVEL, janela } from "@/components/ui/janela";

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
  // Salvando: clicar fora não pode fechar no meio do envio.
  const ocupadoRef = useRef(false);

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
        // Clique no fundo escuro chega ao próprio <dialog>, como Cancelar; o X e
        // o Esc já fechavam. Não fecha enquanto um salvamento está em andamento.
        onClick={(e) => {
          if (e.target === e.currentTarget && !ocupadoRef.current) {
            dialogRef.current?.close();
          }
        }}
        className={janela("md")}
      >
        {isOpen && (
          <ProfilePanel
            name={name}
            accountName={accountName}
            email={email}
            podeExportar={podeExportar}
            ocupadoRef={ocupadoRef}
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
  ocupadoRef,
  onClose,
}: {
  name: string;
  accountName: string;
  email: string;
  podeExportar: boolean;
  ocupadoRef: { current: boolean };
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(
    saveDisplayName,
    undefined,
  );

  // Salvou: fecha e o menu já volta com o nome novo.
  useEffect(() => {
    if (state?.saved) {
      avisarQueSalvou("Nome salvo.");
      onClose();
    }
  }, [state, onClose]);

  useEffect(() => {
    ocupadoRef.current = pending;
  }, [pending, ocupadoRef]);

  // Só faz sentido oferecer a volta para quem está usando outro nome.
  const escolheuOutroNome = name !== accountName;

  // Trocar a senha troca a janela inteira pela tela de senha: não é rolagem para baixo.
  const [trocandoSenha, setTrocandoSenha] = useState(false);
  if (trocandoSenha) {
    return (
      <TrocarSenha
        onVoltar={() => setTrocandoSenha(false)}
        onClose={onClose}
        ocupadoRef={ocupadoRef}
      />
    );
  }

  return (
    // O cabeçalho fica fixo e só o corpo rola: abrir "Trocar minha senha" não
    // empurra o título para fora nem prende o botão Salvar no pé da tela.
    <div className={`flex flex-col ${JANELA_CONTEUDO_ROLAVEL}`}>
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-6 pb-4 pt-6">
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
          className="-mr-3 -mt-2 grid size-11 shrink-0 place-items-center rounded text-2xl leading-none text-steel hover:bg-floor hover:text-ink"
        >
          ×
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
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

        <form action={action} className="space-y-5 border-t border-line pt-5">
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
        </form>

        <button
          type="button"
          onClick={() => setTrocandoSenha(true)}
          className="flex w-full items-center justify-between border-t border-line pt-5 text-left text-sm font-semibold text-ink"
        >
          Trocar minha senha
          <span aria-hidden="true" className="text-steel">
            ›
          </span>
        </button>
      </div>
    </div>
  );
}

/**
 * Trocar a própria senha. Começa fechado: é coisa que se faz de vez em
 * quando, e aberto empurraria o nome — o que se ajusta mais — para longe.
 *
 * Formulário à parte do nome de propósito: o Salvar de um não pode enviar o
 * outro, e a senha atual digitada não deve viajar junto com uma troca de
 * apelido.
 */
function TrocarSenha({
  onVoltar,
  onClose,
  ocupadoRef,
}: {
  onVoltar: () => void;
  onClose: () => void;
  ocupadoRef: { current: boolean };
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<TrocaDeSenhaState, FormData>(
    trocarMinhaSenhaAction,
    undefined,
  );

  useEffect(() => {
    ocupadoRef.current = pending;
  }, [pending, ocupadoRef]);

  // Trocou: os campos se esvaziam, para a senha não ficar parada na tela.
  useEffect(() => {
    if (state?.trocada) {
      formRef.current?.reset();
      vibrarQueSalvou();
    }
  }, [state]);

  const erroEm = (campo: "atual" | "nova" | "repetida") =>
    state?.erro && state.campo === campo ? true : undefined;

  return (
    <div className={`flex flex-col ${JANELA_CONTEUDO_ROLAVEL}`}>
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-6 pb-4 pt-6">
        <div>
          <h2 id="meu-perfil-titulo" className="font-signage text-2xl font-bold">
            Trocar minha senha
          </h2>
          <button
            type="button"
            onClick={onVoltar}
            className="mt-1 text-sm text-steel underline underline-offset-2 hover:text-ink"
          >
            ← Voltar ao meu perfil
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar meu perfil"
          className="-mr-3 -mt-2 grid size-11 shrink-0 place-items-center rounded text-2xl leading-none text-steel hover:bg-floor hover:text-ink"
        >
          ×
        </button>
      </header>

      <form
        ref={formRef}
        action={action}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5"
      >
        <div>
          <label htmlFor="senha-atual" className="mb-2 block text-sm font-semibold text-ink">
            Senha atual
          </label>
          <CampoSenha
            id="senha-atual"
            name="atual"
            required
            autoComplete="current-password"
            aria-invalid={erroEm("atual")}
            aria-describedby={erroEm("atual") ? "senha-erro" : undefined}
            className={`${inputClasses} w-full`}
          />
        </div>

        <div>
          <label htmlFor="senha-nova" className="mb-2 block text-sm font-semibold text-ink">
            Senha nova
          </label>
          <CampoSenha
            id="senha-nova"
            name="nova"
            required
            minLength={SENHA_MIN}
            maxLength={SENHA_MAX}
            autoComplete="new-password"
            aria-invalid={erroEm("nova")}
            aria-describedby={erroEm("nova") ? "senha-erro" : "senha-nova-dica"}
            className={`${inputClasses} w-full`}
          />
          <p id="senha-nova-dica" className="mt-2 text-xs leading-relaxed text-steel">
            Pelo menos {SENHA_MIN} caracteres. Uma frase curta que só você saiba é mais forte e
            mais fácil de lembrar do que uma palavra cheia de símbolos.
          </p>
        </div>

        <div>
          <label htmlFor="senha-repetida" className="mb-2 block text-sm font-semibold text-ink">
            Repita a senha nova
          </label>
          <CampoSenha
            id="senha-repetida"
            name="repetida"
            required
            minLength={SENHA_MIN}
            maxLength={SENHA_MAX}
            autoComplete="new-password"
            aria-invalid={erroEm("repetida")}
            aria-describedby={erroEm("repetida") ? "senha-erro" : undefined}
            className={`${inputClasses} w-full`}
          />
        </div>

        {state?.erro && (
          <p id="senha-erro" role="alert" className="text-sm text-danger">
            {state.erro}
          </p>
        )}
        {state?.trocada && (
          <p role="status" className="text-sm font-semibold text-ink">
            Senha trocada. Se a sua conta estava aberta em outro aparelho, lá ela pede a senha nova.
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="h-11 w-full rounded-[var(--radius-panel)] border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-floor disabled:opacity-60"
        >
          {pending ? "Trocando…" : "Trocar a senha"}
        </button>
      </form>
    </div>
  );
}
