"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/db/client";
import { requirePermission } from "@/modules/auth/dal";
import { CancelarSchema, ItemSchema, type NovoPedidoField, NovoPedidoSchema } from "./order-schema";
import {
  adicionarItem,
  cancelarPedido,
  concluirPedido,
  criarPedido,
  PedidoError,
  removerItem,
} from "./orders";

/** Quem pode dar saída é quem monta e separa pedido: a mesma responsabilidade. */
const PERMISSAO = "stock:move" as const;

const texto = (formData: FormData, campo: string) => {
  const valor = formData.get(campo);
  return typeof valor === "string" ? valor : "";
};

function falhou(error: unknown, contexto: string) {
  if (error instanceof PedidoError) return error.message;
  console.error(contexto, error);
  return "Não foi possível salvar agora. Tente de novo.";
}

export type NovoPedidoState =
  | {
      errors?: Partial<Record<NovoPedidoField, string[]>>;
      message?: string;
      values?: Record<string, string>;
    }
  | undefined;

export async function criarPedidoAction(_state: NovoPedidoState, formData: FormData): Promise<NovoPedidoState> {
  const user = await requirePermission(PERMISSAO);
  const values = {
    customerName: texto(formData, "customerName"),
    customerDocument: texto(formData, "customerDocument"),
    customerPhone: texto(formData, "customerPhone"),
    notes: texto(formData, "notes"),
  };
  const parsed = NovoPedidoSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, message: "Revise os campos destacados.", values };
  }

  let id: string;
  try {
    ({ id } = await criarPedido(db, parsed.data, user.id));
  } catch (error) {
    return { message: falhou(error, "Falha ao abrir pedido"), values };
  }
  revalidatePath("/pedidos");
  redirect(`/pedidos/${id}`);
}

export type ItemState = { error?: string; adicionado?: number } | undefined;

export async function adicionarItemAction(state: ItemState, formData: FormData): Promise<ItemState> {
  const user = await requirePermission(PERMISSAO);
  const orderId = texto(formData, "orderId");
  const parsed = ItemSchema.safeParse({
    medicationId: texto(formData, "medicationId"),
    quantity: texto(formData, "quantity"),
  });
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error);
    return { error: fieldErrors.medicationId?.[0] ?? fieldErrors.quantity?.[0] ?? formErrors[0] };
  }
  try {
    await adicionarItem(db, orderId, parsed.data, user.id);
  } catch (error) {
    return { error: falhou(error, "Falha ao acrescentar item ao pedido") };
  }
  revalidatePath(`/pedidos/${orderId}`);
  // Um número novo a cada item: o formulário sabe que deu certo e se limpa.
  return { adicionado: (state?.adicionado ?? 0) + 1 };
}

export type AcaoPedidoState = { error?: string; feito?: true } | undefined;

export async function removerItemAction(_state: AcaoPedidoState, formData: FormData): Promise<AcaoPedidoState> {
  const user = await requirePermission(PERMISSAO);
  const orderId = texto(formData, "orderId");
  try {
    await removerItem(db, orderId, texto(formData, "itemId"), user.id);
  } catch (error) {
    return { error: falhou(error, "Falha ao tirar item do pedido") };
  }
  revalidatePath(`/pedidos/${orderId}`);
  return { feito: true };
}

export async function concluirPedidoAction(_state: AcaoPedidoState, formData: FormData): Promise<AcaoPedidoState> {
  const user = await requirePermission(PERMISSAO);
  const orderId = texto(formData, "orderId");
  try {
    await concluirPedido(db, orderId, user.id);
  } catch (error) {
    return { error: falhou(error, "Falha ao concluir pedido") };
  }
  revalidatePath("/pedidos");
  revalidatePath(`/pedidos/${orderId}`);
  return { feito: true };
}

export async function cancelarPedidoAction(_state: AcaoPedidoState, formData: FormData): Promise<AcaoPedidoState> {
  const user = await requirePermission(PERMISSAO);
  const orderId = texto(formData, "orderId");
  const parsed = CancelarSchema.safeParse({ reason: texto(formData, "reason") });
  if (!parsed.success) return { error: z.flattenError(parsed.error).fieldErrors.reason?.[0] };
  try {
    await cancelarPedido(db, orderId, parsed.data.reason, user.id);
  } catch (error) {
    return { error: falhou(error, "Falha ao cancelar pedido") };
  }
  revalidatePath("/pedidos");
  revalidatePath(`/pedidos/${orderId}`);
  return { feito: true };
}
