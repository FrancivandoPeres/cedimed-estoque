"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/db/client";
import { requirePermission } from "@/modules/auth/dal";
import { type RegisterStockField, RegisterStockSchema } from "./register-schema";
import { deleteStockItem, StockItemNotFoundError } from "./delete-stock-item";
import { InventoryRuleError, registerStock } from "./register-stock";
import { WithdrawStockSchema } from "./withdraw-schema";
import { PedidoError } from "@/modules/orders/orders";
import {
  InsufficientStockError,
  MixedMedicationError,
  UnavailableStockError,
  type WithdrawStockResult,
  withdrawStock,
} from "./withdraw-stock";

export type RegisterStockState =
  | {
      errors?: Partial<Record<RegisterStockField, string[]>>;
      message?: string;
      /** Valores enviados, para o formulário não perder o que foi digitado. */
      values?: Record<string, string>;
    }
  | undefined;

export async function registerStockAction(
  _state: RegisterStockState,
  formData: FormData,
): Promise<RegisterStockState> {
  const user = await requirePermission("stock:write");

  const values = Object.fromEntries(
    [...formData.entries()]
      .filter(([key, value]) => !key.startsWith("$") && typeof value === "string")
      .map(([key, value]) => [key, value as string]),
  );

  const parsed = RegisterStockSchema.safeParse(values);
  if (!parsed.success) {
    return {
      errors: z.flattenError(parsed.error).fieldErrors,
      message: "Revise os campos destacados.",
      values,
    };
  }

  let result;
  try {
    result = await registerStock(db, parsed.data, user.id);
  } catch (error) {
    if (error instanceof InventoryRuleError) {
      return { errors: { [error.field]: [error.message] }, message: error.message, values };
    }
    console.error("Falha ao registrar medicamento", error);
    return { message: "Não foi possível salvar agora. Tente de novo.", values };
  }

  revalidatePath("/", "layout");

  // "Salvar e criar outro": volta ao cadastro, na mesma posição, para o próximo lote.
  if (formData.get("acao") === "criar-outro") {
    const params = new URLSearchParams({ posicao: result.positionCode, salvo: "1" });
    redirect(`/medicamentos/novo?${params}`);
  }

  const params = new URLSearchParams({
    posicao: result.positionCode,
    registrado: result.stockItemId,
  });
  redirect(`/mapa?${params}`);
}

export type DeleteStockItemState = { error?: string } | undefined;

export async function deleteStockItemAction(
  _state: DeleteStockItemState,
  formData: FormData,
): Promise<DeleteStockItemState> {
  const user = await requirePermission("stock:delete");

  const stockItemId = formData.get("stockItemId");
  if (typeof stockItemId !== "string" || !stockItemId) {
    return { error: "Registro inválido. Atualize a página." };
  }

  try {
    await deleteStockItem(db, stockItemId, user.id);
  } catch (error) {
    if (error instanceof StockItemNotFoundError) return { error: error.message };
    console.error("Falha ao excluir registro de estoque", error);
    return { error: "Não foi possível excluir agora. Tente de novo." };
  }

  revalidatePath("/", "layout");
  return undefined;
}

export type WithdrawStockState =
  | { error?: string; success?: WithdrawStockResult }
  | undefined;

/**
 * Saída (separação) de uma ou mais posições do mesmo medicamento.
 * Não revalida a rota aqui: a tela mostra o resultado e só então pede a atualização
 * da lista, para a mensagem de sucesso não sumir junto com o diálogo.
 */
export async function withdrawStockAction(
  _state: WithdrawStockState,
  formData: FormData,
): Promise<WithdrawStockState> {
  const user = await requirePermission("stock:move");

  const raw = formData.get("lines");
  let lines: unknown;
  try {
    lines = JSON.parse(typeof raw === "string" ? raw : "[]");
  } catch {
    return { error: "Não foi possível ler as quantidades informadas. Tente de novo." };
  }

  const parsed = WithdrawStockSchema.safeParse({
    lines,
    reason: formData.get("reason") ?? undefined,
    orderId: formData.get("orderId") ?? undefined,
  });
  if (!parsed.success) {
    const { formErrors, fieldErrors } = z.flattenError(parsed.error);
    return {
      error:
        fieldErrors.orderId?.[0] ??
        fieldErrors.lines?.[0] ??
        fieldErrors.reason?.[0] ??
        formErrors[0] ??
        "Revise as quantidades.",
    };
  }

  try {
    return { success: await withdrawStock(db, parsed.data, user.id) };
  } catch (error) {
    if (
      error instanceof InsufficientStockError ||
      error instanceof StockItemNotFoundError ||
      error instanceof MixedMedicationError ||
      error instanceof UnavailableStockError ||
      error instanceof PedidoError
    ) {
      return { error: error.message };
    }
    console.error("Falha ao registrar saída de estoque", error);
    return { error: "Não foi possível registrar a saída agora. Tente de novo." };
  }
}
