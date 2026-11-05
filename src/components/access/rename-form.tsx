"use client";

import { vibrarQueSalvou } from "@/components/shell/salvo";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClasses } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { type RenameActionState, renameUserAction } from "@/modules/access/actions";
import { ACCOUNT_NAME_MAX_LENGTH } from "@/modules/access/rename-user";
import { REASON_MAX } from "@/modules/access/rules";

/**
 * Corrigir o nome de quem responde pela conta.
 *
 * Fica separado do formulário de acesso de propósito: ali se decide o que a
 * pessoa pode fazer, aqui só se arruma como ela se chama. Misturar as duas
 * coisas faria uma correção de digitação parecer mudança de poder.
 */
export function RenameForm({
  targetUserId,
  currentName,
  email,
}: {
  targetUserId: string;
  currentName: string;
  email: string;
}) {
  const [state, action, pending] = useActionState<RenameActionState, FormData>(
    async (anterior, dados) => {
      const resultado = await renameUserAction(anterior, dados);
      if (resultado?.saved) vibrarQueSalvou();
      return resultado;
    },
    undefined,
  );

  return (
    <Panel title="Nome do cadastro">
      <form action={action} className="space-y-4 px-5 py-4">
        <input type="hidden" name="targetUserId" value={targetUserId} />

        <p className="text-sm text-steel">
          É este nome que aparece no histórico de movimentações, ao lado de{" "}
          <span className="font-medium text-ink-soft">{email}</span>. O apelido que a pessoa
          escolhe em Meu perfil não muda nada aqui.
        </p>

        <Field
          label="Nome de quem responde pela conta"
          htmlFor="nome-do-cadastro"
          errors={state?.error ? [state.error] : undefined}
        >
          <input
            id="nome-do-cadastro"
            name="name"
            type="text"
            required
            defaultValue={currentName}
            maxLength={ACCOUNT_NAME_MAX_LENGTH}
            aria-invalid={state?.error ? true : undefined}
            aria-describedby={state?.error ? "nome-do-cadastro-erro" : undefined}
            className={inputClasses}
          />
        </Field>

        <Field
          label="Motivo da correção"
          htmlFor="motivo-do-nome"
          hint="Fica registrado na Gestão da T.I., junto com quem corrigiu e o nome anterior. Escreva para quem for ler isso daqui a um ano."
        >
          <input
            id="motivo-do-nome"
            name="reason"
            type="text"
            required
            maxLength={REASON_MAX}
            placeholder="Ex.: cadastro foi feito com o apelido, não com o nome"
            className={inputClasses}
          />
        </Field>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Salvando…" : "Corrigir nome"}
          </Button>
          {state?.saved && (
            <p role="status" className="text-sm font-semibold text-stock">
              Nome corrigido e registrado.
            </p>
          )}
        </div>
      </form>
    </Panel>
  );
}
