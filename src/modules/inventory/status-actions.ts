"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db/client";
import { requirePermission } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { senhaConfirmadaRecentemente } from "@/modules/auth/session";
import {
  ChangeStatusSchema,
  changeStockStatus,
  DecideReleaseSchema,
  decideRelease,
  RequestReleaseSchema,
  requestRelease,
  StockStatusError,
} from "./stock-status";

export type StatusActionState =
  | { error?: string; message?: string; pending?: boolean; senhaNecessaria?: boolean }
  | undefined;

function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Revise os campos.";
}

/**
 * Muda a situação do lote. Reter (quarentena/bloqueio) qualquer um com permissão faz;
 * liberar só quem pode aprovar — os demais entram com pedido de liberação.
 */
export async function changeStockStatusAction(
  _state: StatusActionState,
  formData: FormData,
): Promise<StatusActionState> {
  const user = await requirePermission("status:request");

  const parsed = ChangeStatusSchema.safeParse({
    stockItemId: formData.get("stockItemId"),
    toStatus: formData.get("toStatus"),
    note: formData.get("note"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const liberar = parsed.data.toStatus === "AVAILABLE";
  if (liberar && !can(user, "status:approve")) {
    return { error: "Só um supervisor, gerente, administrador ou o CEO pode liberar um lote." };
  }
  // Liberar lote retido é a decisão mais sensível do estoque: pede a senha de novo.
  if (liberar && !(await senhaConfirmadaRecentemente())) return { senhaNecessaria: true };

  try {
    const result = await changeStockStatus(db, parsed.data, user.id);
    revalidatePath("/", "layout");
    return {
      message: liberar
        ? `Lote liberado em ${result.positionCode}.`
        : `Situação do lote em ${result.positionCode} atualizada.`,
    };
  } catch (error) {
    if (error instanceof StockStatusError) return { error: error.message };
    console.error("Falha ao mudar a situação do lote", error);
    return { error: "Não foi possível mudar a situação agora. Tente de novo." };
  }
}

/** Pedido de liberação de quem não pode aprovar: vai para a fila do supervisor. */
export async function requestReleaseAction(
  _state: StatusActionState,
  formData: FormData,
): Promise<StatusActionState> {
  const user = await requirePermission("status:request");

  const parsed = RequestReleaseSchema.safeParse({
    stockItemId: formData.get("stockItemId"),
    note: formData.get("note"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };

  try {
    const result = await requestRelease(db, parsed.data, user.id);
    revalidatePath("/", "layout");
    return {
      message: `Pedido enviado. O lote em ${result.positionCode} será liberado após a aprovação.`,
      pending: true,
    };
  } catch (error) {
    if (error instanceof StockStatusError) return { error: error.message };
    console.error("Falha ao pedir liberação do lote", error);
    return { error: "Não foi possível enviar o pedido agora. Tente de novo." };
  }
}

/** Aprovação ou recusa do pedido, por gerente, administrador ou proprietário. */
export async function decideReleaseAction(
  _state: StatusActionState,
  formData: FormData,
): Promise<StatusActionState> {
  const user = await requirePermission("status:approve");
  // Aprovar ou recusar liberação: pede a senha de novo neste aparelho.
  if (!(await senhaConfirmadaRecentemente())) return { senhaNecessaria: true };

  const parsed = DecideReleaseSchema.safeParse({
    requestId: formData.get("requestId"),
    decision: formData.get("decision"),
    note: formData.get("note"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };

  try {
    const result = await decideRelease(db, parsed.data, user.id);
    revalidatePath("/", "layout");
    return {
      message: result.approved
        ? `Lote liberado em ${result.positionCode}. ${result.medicationName} já pode ter saída.`
        : `Pedido recusado. O lote em ${result.positionCode} continua retido.`,
    };
  } catch (error) {
    if (error instanceof StockStatusError) return { error: error.message };
    console.error("Falha ao decidir o pedido de liberação", error);
    return { error: "Não foi possível registrar a decisão agora. Tente de novo." };
  }
}
