"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db/client";
import { USER_ROLES } from "@/db/schema";
import { requirePermission } from "@/modules/auth/dal";
import { PERMISSIONS } from "@/modules/auth/permissions";
import { applyAccessChange, loadTarget } from "./apply-change";
import { AccountNameSchema, renameUser, UserNotFoundError } from "./rename-user";
import { AccessRuleError, assertCanManageUser, REASON_MAX } from "./rules";

export type AccessActionState =
  | { error?: string; message?: string; needsConfirmation?: boolean }
  | undefined;

const AccessChangeSchema = z.object({
  targetUserId: z.string().min(1, { error: "Usuário inválido." }),
  role: z.enum(USER_ROLES, { error: "Perfil inválido." }),
  permissions: z.array(z.enum(PERMISSIONS)),
  active: z.boolean(),
  reason: z.string().trim().max(REASON_MAX, { error: "Motivo longo demais." }),
  confirmation: z.string().optional(),
});

/**
 * Salva o acesso de uma pessoa.
 *
 * A autorização acontece aqui, no servidor, em três camadas e nesta ordem:
 *
 * 1. `requirePermission("users:manage")` — quem não tem a capacidade nunca
 *    chega na regra; a ação só existe para quem gerencia acessos. Como esta é
 *    uma Server Action, ela é um endpoint de verdade: chamar direto, sem passar
 *    pela tela, cai exatamente na mesma checagem.
 * 2. `assertCanManageUser` — hierarquia e proibição de alterar o próprio acesso.
 * 3. `applyAccessChange` — relê o alvo dentro da transação e roda as regras
 *    contra o estado de agora, incluindo teto de permissão, trava do último
 *    gestor, motivo obrigatório e confirmação das alterações críticas.
 *
 * O formulário da tela não decide nada: ele só desenha o que estas regras
 * permitem.
 */
export async function saveUserAccessAction(
  _state: AccessActionState,
  formData: FormData,
): Promise<AccessActionState> {
  const actor = await requirePermission("users:manage");

  const parsed = AccessChangeSchema.safeParse({
    targetUserId: formData.get("targetUserId"),
    role: formData.get("role"),
    // Checkbox só chega no envio quando está marcada.
    permissions: formData.getAll("permissions").map(String),
    active: formData.get("active") === "on",
    reason: formData.get("reason") ?? "",
    confirmation: formData.get("confirmation") ?? undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Revise os campos." };
  }

  const { targetUserId, ...input } = parsed.data;

  try {
    const target = await loadTarget(db, targetUserId);
    assertCanManageUser(actor, target);

    const result = await applyAccessChange(db, actor, targetUserId, input);

    // O acesso muda para todo mundo na próxima navegação, sem reiniciar nada.
    revalidatePath("/", "layout");

    const count = result.changes.length;
    return {
      message: `${count === 1 ? "1 alteração salva" : `${count} alterações salvas`} no acesso de ${target.name}.`,
    };
  } catch (error) {
    if (error instanceof AccessRuleError) {
      return { error: error.message, needsConfirmation: error.code === "CONFIRMATION_REQUIRED" };
    }
    console.error("Falha ao salvar o acesso", error);
    return { error: "Não foi possível salvar agora. Tente de novo." };
  }
}

export type RenameActionState = { error?: string; saved?: true } | undefined;

/**
 * Corrige o nome de quem responde por uma conta.
 *
 * Não passa pela hierarquia de `assertCanManageUser` de propósito — ver o
 * comentário em rename-user.ts. A porta aqui é a capacidade `users:rename`,
 * que só o dono e a T.I. têm, e toda correção fica no livro-razão.
 */
export async function renameUserAction(
  _state: RenameActionState,
  formData: FormData,
): Promise<RenameActionState> {
  const actor = await requirePermission("users:rename");

  const targetUserId = String(formData.get("targetUserId") ?? "");
  if (!targetUserId) return { error: "Usuário inválido." };

  const parsed = AccountNameSchema.safeParse({
    name: formData.get("name"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error);
    return {
      error:
        fieldErrors.name?.[0] ?? fieldErrors.reason?.[0] ?? formErrors[0] ?? "Revise os campos.",
    };
  }

  try {
    await renameUser(db, actor.id, targetUserId, parsed.data);
  } catch (error) {
    if (error instanceof UserNotFoundError) return { error: error.message };
    console.error("Falha ao corrigir o nome do cadastro", error);
    return { error: "Não foi possível salvar agora. Tente de novo." };
  }

  // O nome aparece no menu, no rastro e na matriz: o layout inteiro refaz.
  revalidatePath("/", "layout");
  return { saved: true };
}
