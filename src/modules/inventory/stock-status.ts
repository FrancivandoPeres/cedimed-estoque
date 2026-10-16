import { and, desc, eq } from "drizzle-orm";
import * as z from "zod";
import type { db as Database } from "@/db/client";
import {
  batches,
  medications,
  positions,
  releaseRequests,
  type StockItemStatus,
  stockItems,
  stockMovements,
} from "@/db/schema";
import { STOCK_STATUS_LABELS } from "./labels";

type Db = typeof Database;

export const NOTE_MIN = 5;
export const NOTE_MAX = 300;

const note = z
  .string()
  .trim()
  .min(NOTE_MIN, { error: "Escreva o motivo (pelo menos 5 caracteres)." })
  .max(NOTE_MAX, { error: `Use no máximo ${NOTE_MAX} caracteres.` });

/** Restringir (quarentena/bloqueio) ou liberar direto: sempre com motivo escrito. */
export const ChangeStatusSchema = z.object({
  stockItemId: z.string().min(1),
  toStatus: z.enum(["AVAILABLE", "QUARANTINE", "BLOCKED"]),
  note,
});

/** Pedido de liberação feito por quem não pode aprovar. */
export const RequestReleaseSchema = z.object({
  stockItemId: z.string().min(1),
  note,
});

export const DecideReleaseSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(["APPROVE", "REJECT"]),
  note: z.string().trim().max(NOTE_MAX, { error: `Use no máximo ${NOTE_MAX} caracteres.` }).optional(),
});

export class StockStatusError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StockStatusError";
  }
}

async function loadItem(tx: Parameters<Parameters<Db["transaction"]>[0]>[0], stockItemId: string) {
  const [item] = await tx
    .select({
      id: stockItems.id,
      status: stockItems.status,
      quantity: stockItems.quantity,
      batchId: stockItems.batchId,
      batchNumber: batches.batchNumber,
      positionId: stockItems.positionId,
      positionCode: positions.code,
      medicationName: medications.name,
    })
    .from(stockItems)
    .innerJoin(batches, eq(batches.id, stockItems.batchId))
    .innerJoin(medications, eq(medications.id, batches.medicationId))
    .innerJoin(positions, eq(positions.id, stockItems.positionId))
    .where(eq(stockItems.id, stockItemId))
    .limit(1);
  if (!item) throw new StockStatusError("Este registro não existe mais. Atualize a página.");
  return item;
}

/**
 * Registra a mudança de situação no livro-razão, para o histórico mostrar
 * quem mudou, quando e por quê.
 */
async function recordStatusMovement(
  tx: Parameters<Parameters<Db["transaction"]>[0]>[0],
  item: Awaited<ReturnType<typeof loadItem>>,
  from: StockItemStatus,
  to: StockItemStatus,
  reason: string,
  userId: string,
) {
  await tx.insert(stockMovements).values({
    type: "STATUS",
    batchId: item.batchId,
    fromPositionId: item.positionId,
    quantity: item.quantity,
    reason: `${STOCK_STATUS_LABELS[from]} → ${STOCK_STATUS_LABELS[to]}: ${reason}`,
    userId,
  });
}

export interface ChangeStatusResult {
  medicationName: string;
  positionCode: string;
  batchNumber: string;
  fromStatus: StockItemStatus;
  toStatus: StockItemStatus;
}

/** Muda a situação do lote na hora. Liberar exige permissão de aprovação. */
export async function changeStockStatus(
  database: Db,
  input: z.infer<typeof ChangeStatusSchema>,
  userId: string,
): Promise<ChangeStatusResult> {
  return database.transaction(async (tx) => {
    const item = await loadItem(tx, input.stockItemId);
    if (item.status === input.toStatus) {
      throw new StockStatusError(
        `Este lote já está como ${STOCK_STATUS_LABELS[input.toStatus].toLowerCase()}.`,
      );
    }

    await tx
      .update(stockItems)
      .set({ status: input.toStatus })
      .where(eq(stockItems.id, item.id));

    // Um pedido pendente deixa de fazer sentido quando a situação muda por fora.
    await tx
      .update(releaseRequests)
      .set({
        status: "REJECTED",
        decidedBy: userId,
        decidedAt: new Date(),
        decisionNote: "Situação alterada diretamente.",
      })
      .where(
        and(eq(releaseRequests.stockItemId, item.id), eq(releaseRequests.status, "PENDING")),
      );

    await recordStatusMovement(tx, item, item.status, input.toStatus, input.note, userId);

    return {
      medicationName: item.medicationName,
      positionCode: item.positionCode,
      batchNumber: item.batchNumber,
      fromStatus: item.status,
      toStatus: input.toStatus,
    };
  });
}

/** Pede a liberação de um lote retido. Quem pede não decide. */
export async function requestRelease(
  database: Db,
  input: z.infer<typeof RequestReleaseSchema>,
  userId: string,
) {
  return database.transaction(async (tx) => {
    const item = await loadItem(tx, input.stockItemId);
    if (item.status === "AVAILABLE") {
      throw new StockStatusError("Este lote já está disponível.");
    }

    const [pending] = await tx
      .select({ id: releaseRequests.id })
      .from(releaseRequests)
      .where(
        and(eq(releaseRequests.stockItemId, item.id), eq(releaseRequests.status, "PENDING")),
      )
      .limit(1);
    if (pending) {
      throw new StockStatusError("Já existe um pedido de liberação aguardando aprovação.");
    }

    const [created] = await tx
      .insert(releaseRequests)
      .values({
        stockItemId: item.id,
        fromStatus: item.status,
        note: input.note,
        requestedBy: userId,
      })
      .returning({ id: releaseRequests.id });

    return {
      requestId: created.id,
      medicationName: item.medicationName,
      positionCode: item.positionCode,
      batchNumber: item.batchNumber,
    };
  });
}

export interface DecideReleaseResult {
  approved: boolean;
  medicationName: string;
  positionCode: string;
  batchNumber: string;
}

/** Aprova (liberando o lote) ou recusa um pedido. Só quem tem permissão de aprovação. */
export async function decideRelease(
  database: Db,
  input: z.infer<typeof DecideReleaseSchema>,
  userId: string,
): Promise<DecideReleaseResult> {
  return database.transaction(async (tx) => {
    const [request] = await tx
      .select()
      .from(releaseRequests)
      .where(eq(releaseRequests.id, input.requestId))
      .limit(1);
    if (!request) throw new StockStatusError("Pedido não encontrado. Atualize a página.");
    if (request.status !== "PENDING") {
      throw new StockStatusError("Este pedido já foi decidido por outra pessoa.");
    }

    const item = await loadItem(tx, request.stockItemId);
    const approved = input.decision === "APPROVE";

    await tx
      .update(releaseRequests)
      .set({
        status: approved ? "APPROVED" : "REJECTED",
        decidedBy: userId,
        decidedAt: new Date(),
        decisionNote: input.note ?? null,
      })
      .where(eq(releaseRequests.id, request.id));

    if (approved) {
      await tx
        .update(stockItems)
        .set({ status: "AVAILABLE" })
        .where(eq(stockItems.id, item.id));

      const reason = input.note
        ? `${request.note} | Aprovado: ${input.note}`
        : `${request.note} | Aprovado`;
      await recordStatusMovement(tx, item, item.status, "AVAILABLE", reason, userId);
    } else {
      /**
       * A recusa também entra no histórico, mesmo sem o lote mudar de
       * situação. Sem isto, um pedido negado não apareceria em lugar nenhum
       * das movimentações — e negar uma liberação é decisão que precisa de
       * dono e de data tanto quanto aprovar.
       */
      await tx.insert(stockMovements).values({
        type: "STATUS",
        batchId: item.batchId,
        fromPositionId: item.positionId,
        quantity: item.quantity,
        reason: `Liberação recusada — lote segue ${STOCK_STATUS_LABELS[item.status].toLowerCase()}: ${
          input.note ? `${request.note} | Recusado: ${input.note}` : `${request.note} | Recusado`
        }`,
        userId,
      });
    }

    return {
      approved,
      medicationName: item.medicationName,
      positionCode: item.positionCode,
      batchNumber: item.batchNumber,
    };
  });
}

/** Pedido pendente de um lote (para a tela mostrar "aguardando aprovação"). */
export async function getPendingRequest(database: Db, stockItemId: string) {
  const [pending] = await database
    .select()
    .from(releaseRequests)
    .where(
      and(eq(releaseRequests.stockItemId, stockItemId), eq(releaseRequests.status, "PENDING")),
    )
    .orderBy(desc(releaseRequests.createdAt))
    .limit(1);
  return pending ?? null;
}
