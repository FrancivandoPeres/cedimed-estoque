"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db/client";
import { USER_ROLES } from "@/db/schema";
import { requirePermission, requireUser } from "@/modules/auth/dal";
import { PERMISSIONS } from "@/modules/auth/permissions";
import { applyAccessChange, loadTarget } from "./apply-change";
import {
  cancelarApelido,
  ContaNaoEncontradaError,
  limparHistoricoDeNomes,
  marcarAvisoLido,
  SemApelidoError,
} from "./moderate-display-name";
import { NomeEmUsoError } from "./nome-em-uso";
import { AccountNameSchema, renameUser, UserNotFoundError } from "./rename-user";
import { AccessRuleError, assertCanManageUser } from "./rules";

export type AccessActionState =
  | { error?: string; message?: string; needsConfirmation?: boolean }
  | undefined;

const AccessChangeSchema = z.object({
  targetUserId: z.string().min(1, { error: "Usuário inválido." }),
  role: z.enum(USER_ROLES, { error: "Perfil inválido." }),
  permissions: z.array(z.enum(PERMISSIONS)),
  active: z.boolean(),
  confirmation: z.string().optional(),
});

/** Fica no livro-razão de cada linha alterada. A tela não pede motivo. */
const MOTIVO_DA_TELA = "Alteração feita pela tela de acesso";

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
 *    gestor e confirmação das alterações críticas.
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
    confirmation: formData.get("confirmation") ?? undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Revise os campos." };
  }

  const { targetUserId, ...input } = parsed.data;

  try {
    const target = await loadTarget(db, targetUserId);
    assertCanManageUser(actor, target);

    const result = await applyAccessChange(db, actor, targetUserId, {
      ...input,
      reason: MOTIVO_DA_TELA,
    });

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
    if (error instanceof NomeEmUsoError) return { error: error.message };
    console.error("Falha ao corrigir o nome do cadastro", error);
    return { error: "Não foi possível salvar agora. Tente de novo." };
  }

  // O nome aparece no menu, no rastro e na matriz: o layout inteiro refaz.
  revalidatePath("/", "layout");
  return { saved: true };
}

export type CancelarApelidoState =
  | { error?: string; cancelado?: { apelido: string; nomeDoCadastro: string } }
  | undefined;

/**
 * A T.I. cancela o apelido de alguém e devolve o nome do cadastro.
 *
 * `users:moderate-name` é capacidade de papel: só da T.I., nem o dono tem, e
 * não se concede por ajuste individual. O botão vive na Gestão da T.I., que
 * já é tela fechada — mas tela esconde, não defende, e a conferência de
 * verdade é esta linha.
 */
export async function cancelarApelidoAction(
  _state: CancelarApelidoState,
  formData: FormData,
): Promise<CancelarApelidoState> {
  const actor = await requirePermission("users:moderate-name");

  const targetUserId = String(formData.get("targetUserId") ?? "").trim();
  if (!targetUserId) return { error: "Conta inválida. Atualize a página." };

  try {
    const cancelado = await cancelarApelido(db, actor.id, targetUserId);
    revalidatePath("/", "layout");
    return { cancelado };
  } catch (error) {
    if (error instanceof SemApelidoError || error instanceof ContaNaoEncontradaError) {
      return { error: error.message };
    }
    console.error("Falha ao cancelar o apelido", error);
    return { error: "Não foi possível cancelar agora. Tente de novo." };
  }
}

/**
 * A pessoa deu o recado por lido.
 *
 * Não confere permissão nenhuma de propósito: todo mundo pode dar por lido o
 * próprio recado. Quem é o dono, quem decide é o servidor pela sessão — o
 * identificador que chega do navegador só entra na condição junto com ele.
 */
export async function marcarAvisoLidoAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const noticeId = String(formData.get("aviso") ?? "").trim();
  if (!noticeId) return;

  try {
    await marcarAvisoLido(db, user.id, noticeId);
  } catch (error) {
    console.error("Falha ao marcar o aviso como lido", error);
  }
  revalidatePath("/", "layout");
}

export type LimparHistoricoState = { error?: string; ocultadas?: number } | undefined;

/**
 * A T.I. limpa a tela do Histórico dos Nomes.
 *
 * Não apaga nada — grava a marca de onde a tela passa a começar. A diferença
 * está em moderate-display-name.ts, e é o que permite a seção continuar
 * valendo como prova depois de limpa.
 */
export async function limparHistoricoAction(): Promise<LimparHistoricoState> {
  const actor = await requirePermission("users:moderate-name");

  try {
    const { ocultadas } = await limparHistoricoDeNomes(db, actor.id);
    revalidatePath("/usuarios/auditoria");
    return { ocultadas };
  } catch (error) {
    console.error("Falha ao limpar o histórico de nomes", error);
    return { error: "Não foi possível limpar agora. Tente de novo." };
  }
}
