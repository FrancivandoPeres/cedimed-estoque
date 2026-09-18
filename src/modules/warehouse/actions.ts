"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db/client";
import { requirePermission } from "@/modules/auth/dal";
import {
  PositionNotFoundError,
  SaveSectorsSchema,
  savePositionSectors,
} from "./position-sector";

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
