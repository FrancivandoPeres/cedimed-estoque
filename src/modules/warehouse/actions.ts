"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/db/client";
import { requirePermission } from "@/modules/auth/dal";
import {
  acrescentarCorredor,
  type CorredorAcrescentado,
  type CorredorRemovido,
  EstruturaError,
  removerCorredor,
} from "./expansion";
import {
  PositionNotFoundError,
  SaveSectorsSchema,
  savePositionSectors,
} from "./position-sector";
import { mapUrl } from "./map-url";
import { getDefaultWarehouse } from "./queries";

export type SaveSectorsState = { error?: string; saved?: number } | undefined;

/** Grava as etiquetas de setor das posições de um andar. */
export async function savePositionSectorsAction(
  _state: SaveSectorsState,
  formData: FormData,
): Promise<SaveSectorsState> {
  await requirePermission("stock:write");

  const raw = formData.get("sectors");
  let sectors: unknown;
  try {
    sectors = JSON.parse(typeof raw === "string" ? raw : "[]");
  } catch {
    return { error: "Não foi possível ler os setores informados. Tente de novo." };
  }

  const parsed = SaveSectorsSchema.safeParse({ sectors });
  if (!parsed.success) {
    const { formErrors, fieldErrors } = z.flattenError(parsed.error);
    return { error: fieldErrors.sectors?.[0] ?? formErrors[0] ?? "Revise os setores." };
  }

  try {
    const saved = await savePositionSectors(db, parsed.data.sectors);
    revalidatePath("/", "layout");
    return { saved };
  } catch (error) {
    if (error instanceof PositionNotFoundError) return { error: error.message };
    console.error("Falha ao salvar setores das posições", error);
    return { error: "Não foi possível salvar agora. Tente de novo." };
  }
}

export type NovoCorredorState = { error?: string; criado?: CorredorAcrescentado } | undefined;

/**
 * Acrescenta um corredor ao estoque. Chega do mapa, de quem tem
 * `structure:extend` — gerente, administrador, CEO e T.I.
 *
 * Não recebe medida nenhuma, de propósito: o corredor novo sai igual aos que
 * já existem, e o formato é lido do próprio galpão no servidor. Não há campo
 * para preencher na tela, e por isso também não há campo para forjar.
 *
 * Não existe ação irmã que remova, e isso é a regra, não uma pendência: o
 * código de uma posição já vai para a etiqueta da prateleira e para o
 * histórico de movimentação no instante em que ela nasce. Desfazer é trabalho
 * de banco, com a T.I.
 */
export async function acrescentarCorredorAction(): Promise<NovoCorredorState> {
  const user = await requirePermission("structure:extend");

  const warehouse = await getDefaultWarehouse();
  if (!warehouse) return { error: "Nenhum estoque cadastrado para receber o corredor." };

  try {
    const criado = await acrescentarCorredor(db, warehouse.id, user.id);
    revalidatePath("/", "layout");
    return { criado };
  } catch (error) {
    if (error instanceof EstruturaError) return { error: error.message };
    console.error("Falha ao acrescentar corredor", error);
    return { error: "Não foi possível acrescentar o corredor agora. Tente de novo." };
  }
}

export type RemoverCorredorState = { error?: string; removido?: CorredorRemovido } | undefined;

/**
 * Apaga um corredor que nunca foi usado. Só da T.I. — `structure:remove` é
 * capacidade de papel, não se concede nem se retira por ajuste individual, e
 * nem o dono a tem.
 *
 * O motivo do impedimento é conferido de novo lá dentro, na mesma transação
 * que apaga. A tela só esconde o botão; esconder não é defender.
 */
export async function removerCorredorAction(
  _state: RemoverCorredorState,
  formData: FormData,
): Promise<RemoverCorredorState> {
  const user = await requirePermission("structure:remove");

  const numero = Number(formData.get("corredor"));
  if (!Number.isInteger(numero) || numero < 1) {
    return { error: "Corredor inválido. Atualize o mapa e tente de novo." };
  }

  const warehouse = await getDefaultWarehouse();
  if (!warehouse) return { error: "Nenhum estoque cadastrado." };

  let desceram = 0;
  try {
    desceram = (await removerCorredor(db, warehouse.id, numero, user.id)).renumerados.length;
  } catch (error) {
    if (error instanceof EstruturaError) return { error: error.message };
    console.error("Falha ao remover corredor", error);
    return { error: "Não foi possível remover o corredor agora. Tente de novo." };
  }

  revalidatePath("/", "layout");
  /*
   * Sai daqui direto para o mapa geral, e no servidor.
   *
   * Mandar a tela trocar pelo cliente, depois da resposta, abria uma fresta:
   * a revalidação redesenhava primeiro a tela do corredor que acabou de ser
   * apagado, e quem removia via um "O corredor 5 não existe" antes de chegar
   * ao mapa. Redirecionando aqui, essa tela não chega a existir no caminho.
   *
   * `redirect` funciona lançando — fica fora do try de propósito, senão o
   * catch acima o engoliria como se fosse falha na remoção.
   */
  redirect(mapUrl.afterRemoval(numero, desceram));
}
