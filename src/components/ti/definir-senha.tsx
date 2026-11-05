"use client";

import { vibrarQueSalvou } from "@/components/shell/salvo";
import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CampoSenha } from "@/components/ui/campo-senha";
import { SENHA_MIN } from "@/modules/access/credenciais";
import { comecoDaSenha, SORTEIO_NA_SENHA } from "@/modules/access/senha-padrao";
import {
  type CredencialState,
  definirSenhaAction,
} from "@/modules/access/credenciais-actions";
import { janela } from "@/components/ui/janela";

/**
 * Definir uma senha nova para quem perdeu a sua.
 *
 * O diálogo tem dois momentos: o pedido e a entrega. Depois que a senha
 * existe, o formulário sai de cena e fica só ela, grande, com o aviso de que
 * não volta — porque esse é o único instante em que ela pode ser lida por
 * alguém. Fechar sem anotar custa criar outra.
 */
export function DefinirSenha({
  targetUserId,
  nome,
}: {
  targetUserId: string;
  nome: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAberto(true);
          dialogRef.current?.showModal();
        }}
        className="inline-flex min-h-11 items-center rounded-[var(--radius-slot)] border border-line px-2.5 py-1.5 text-xs font-semibold lg:min-h-0 text-ink transition-colors hover:border-steel hover:bg-floor"
      >
        Criar senha nova
        <span className="sr-only"> para {nome}</span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`senha-${targetUserId}`}
        onClose={() => setAberto(false)}
        className={janela("md")}
      >
        {aberto && (
          <Conteudo
            targetUserId={targetUserId}
            nome={nome}
            onClose={() => dialogRef.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}

function Conteudo({
  targetUserId,
  nome,
  onClose,
}: {
  targetUserId: string;
  nome: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<CredencialState, FormData>(
    async (anterior, dados) => {
      const resultado = await definirSenhaAction(anterior, dados);
      if (resultado?.senhaCriada) vibrarQueSalvou();
      return resultado;
    },
    undefined,
  );

  if (state?.senhaCriada) {
    return <Entrega senha={state.senhaCriada.senha} nome={state.senhaCriada.nome} onClose={onClose} />;
  }

  return (
    <Pedido
      targetUserId={targetUserId}
      nome={nome}
      action={action}
      pending={pending}
      erro={state?.erro}
      onClose={onClose}
    />
  );
}

function Pedido({
  targetUserId,
  nome,
  action,
  pending,
  erro,
  onClose,
}: {
  targetUserId: string;
  nome: string;
  action: (formData: FormData) => void;
  pending: boolean;
  erro?: string;
  onClose: () => void;
}) {
  const [escolher, setEscolher] = useState(false);

  return (
    <form action={action} className="flex flex-col">
      <input type="hidden" name="targetUserId" value={targetUserId} />

      <header className="border-b border-line px-6 pb-4 pt-6">
        <h2 id={`senha-${targetUserId}`} className="font-signage text-2xl font-bold">
          Criar senha nova
        </h2>
        <p className="mt-1 text-sm text-steel">Para {nome}</p>
      </header>

      <div className="flex flex-col gap-4 px-6 py-5">
        <fieldset className="border-0 p-0">
          <legend className="text-xs font-semibold text-steel">A senha</legend>
          <div className="mt-2 flex flex-col gap-2">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-[var(--radius-slot)] border px-3 py-2.5 ${
                escolher ? "border-line" : "border-signal bg-signal-soft"
              }`}
            >
              <input
                type="radio"
                name="origem"
                checked={!escolher}
                onChange={() => setEscolher(false)}
                className="mt-0.5 accent-[var(--color-signal)]"
              />
              <span>
                <span className="block text-sm font-semibold">O sistema cria a senha</span>
                {/* Mostrar o começo tira a dúvida antes de criar: a senha só
                    aparece uma vez, e é tarde para descobrir a forma dela. */}
                <span className="block text-xs text-steel">
                  Fica{" "}
                  <span className="tabular font-semibold text-ink-soft">
                    {comecoDaSenha(nome)}
                    {"·".repeat(SORTEIO_NA_SENHA)}
                  </span>{" "}
                  — os {SORTEIO_NA_SENHA} últimos sorteados, para ninguém adivinhar a do colega.
                </span>
              </span>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-[var(--radius-slot)] border px-3 py-2.5 ${
                escolher ? "border-signal bg-signal-soft" : "border-line"
              }`}
            >
              <input
                type="radio"
                name="origem"
                checked={escolher}
                onChange={() => setEscolher(true)}
                className="mt-0.5 accent-[var(--color-signal)]"
              />
              <span className="text-sm font-semibold">Eu escolho a senha</span>
            </label>
          </div>
        </fieldset>

        {/*
          O campo some quando o sistema é quem sorteia. Fica desmontado, não
          escondido: campo escondido continua sendo enviado, e uma senha
          digitada por engano venceria o sorteio sem ninguém notar.
        */}
        {escolher && (
          <div>
            <label htmlFor={`escolhida-${targetUserId}`} className="text-xs font-semibold text-steel">
              A senha que você escolheu
            </label>
            <CampoSenha
              id={`escolhida-${targetUserId}`}
              name="senha"
              required
              minLength={SENHA_MIN}
              /* "new-password" é o que faz o navegador entender que aqui nasce
                 uma senha, e não se oferecer para repetir a que ele guardou.
                 Com "off" ele ignorava e escrevia o e-mail de quem está
                 logado — virava a senha do outro sem ninguém ver. */
              autoComplete="new-password"
              className="tabular mt-1 h-11 w-full rounded-[var(--radius-slot)] border border-line bg-surface px-3 text-sm text-ink outline-offset-2 focus:outline focus:outline-2 focus:outline-signal"
            />
            <p className="mt-1.5 text-xs text-steel">
              Pelo menos {SENHA_MIN} caracteres. Use o olho para conferir antes de criar.
            </p>
          </div>
        )}

        <div>
          <label htmlFor={`motivo-senha-${targetUserId}`} className="text-xs font-semibold text-steel">
            Motivo (fica registrado)
          </label>
          <textarea
            id={`motivo-senha-${targetUserId}`}
            name="reason"
            required
            rows={2}
            /* `textarea`, e não `input`: o navegador procura um campo de
               texto logo acima da senha para oferecer o usuário salvo, e
               enchia este com o e-mail de quem está logado — que passa no
               mínimo de caracteres e entraria no registro como motivo de
               verdade. A heurística não olha para `textarea`. */
            className="mt-1 w-full resize-y rounded-[var(--radius-slot)] border border-line bg-surface px-3 py-2.5 text-sm leading-relaxed text-ink outline-offset-2 focus:outline focus:outline-2 focus:outline-signal"
          />
        </div>

        <div className="border-t border-line pt-4">
          <label
            htmlFor={`confirma-senha-${targetUserId}`}
            className="text-xs font-semibold text-steel"
          >
            Confirme com a SUA senha
          </label>
          <CampoSenha
            id={`confirma-senha-${targetUserId}`}
            name="confirmation"
            required
            /* "new-password" não é literalmente verdade: a senha aqui é a
               que já existe. É, porém, o único valor que o Chrome respeita
               como "não preencha com a senha guardada" — com "off" ele
               preenche assim mesmo, e foi o que vimos acontecer.

               Importa porque este campo existe para travar quem encontrou o
               computador destravado. Um gerenciador que o resolve sozinho
               desarma a tranca justamente no caso que ela defende. */
            autoComplete="new-password"
            className="mt-1 h-11 w-full rounded-[var(--radius-slot)] border border-line bg-surface px-3 text-sm text-ink outline-offset-2 focus:outline focus:outline-2 focus:outline-signal"
          />
          <p className="mt-1.5 text-xs leading-relaxed text-steel">
            É o que impede que alguém que encontre este computador destravado troque a senha de
            todo mundo.
          </p>
        </div>

        <p className="rounded-[var(--radius-slot)] bg-floor px-3 py-2.5 text-sm leading-relaxed text-ink-soft">
          Ao concluir: {nome} recebe um aviso dentro do sistema, as sessões abertas dessa conta
          caem na hora, e a senha aparece <strong className="font-semibold">uma vez só</strong>.
        </p>
      </div>

      <footer className="border-t border-line px-6 py-4">
        {erro && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {erro}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Criando…" : "Criar senha"}
          </Button>
        </div>
      </footer>
    </form>
  );
}

function Entrega({
  senha,
  nome,
  onClose,
}: {
  senha: string;
  nome: string;
  onClose: () => void;
}) {
  const [copiada, setCopiada] = useState(false);

  return (
    <div className="flex flex-col">
      <header className="border-b border-line px-6 pb-4 pt-6">
        <h2 className="font-signage text-2xl font-bold">Senha criada para {nome}</h2>
        <p className="mt-1 text-sm text-steel">Entregue em mãos. Esta tela não volta.</p>
      </header>

      <div className="flex flex-col gap-4 px-6 py-5">
        <div className="flex items-stretch gap-2">
          <output className="tabular flex flex-1 items-center justify-center rounded-[var(--radius-slot)] border border-signal bg-floor px-3 py-4 text-2xl font-bold tracking-wider text-ink">
            {senha}
          </output>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(senha).then(
                () => setCopiada(true),
                () => setCopiada(false),
              );
            }}
            className="w-24 shrink-0 rounded-[var(--radius-slot)] border border-line text-xs font-semibold text-ink transition-colors hover:border-steel hover:bg-floor"
          >
            {copiada ? "Copiada" : "Copiar"}
          </button>
        </div>

        <p className="rounded-[var(--radius-slot)] bg-signal-soft px-3 py-2.5 text-sm leading-relaxed text-attention-ink">
          <strong className="font-bold">Anote ou copie agora.</strong> Ao fechar, nem você
          consegue ver esta senha de novo — o sistema guarda só a marca dela. Se perder, é só
          criar outra.
        </p>

        <ul className="flex flex-col gap-1.5 text-sm text-ink-soft">
          <li>{nome} recebeu um aviso dentro do sistema.</li>
          <li>As sessões abertas dessa conta caíram: para entrar, só com a senha nova.</li>
          <li>Ficou no registro: você, a data e o motivo. A senha, não.</li>
        </ul>
      </div>

      <footer className="border-t border-line px-6 py-4 text-right">
        <Button type="button" onClick={onClose}>
          Já anotei, fechar
        </Button>
      </footer>
    </div>
  );
}
