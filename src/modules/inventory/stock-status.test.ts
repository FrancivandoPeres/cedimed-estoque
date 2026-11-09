import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { pedidoDeTeste } from "@/test/pedido-de-teste";
import { createTestDb, type TestDb } from "@/test/test-db";
import type { RegisterStockInput } from "./register-schema";
import { registerStock } from "./register-stock";
import {
  ChangeStatusSchema,
  changeStockStatus,
  decideRelease,
  getPendingRequest,
  requestRelease,
  StockStatusError,
} from "./stock-status";
import { UnavailableStockError, withdrawStock } from "./withdraw-stock";

let t: TestDb;
let itemId: string;
let approverId: string;
let ped: string;

const entry = (overrides: Partial<RegisterStockInput> = {}): RegisterStockInput => ({
  name: "Paracetamol 500mg",
  medicationId: undefined,
  invoiceNumber: "128449",
  invoiceSeries: "1",
  supplierName: "Dimed S/A Distribuidora",
  supplierCnpj: "92665611000177",
  batchNumber: "L001",
  quantity: 50,
  expiryDate: "2027-10-01",
  positionId: t.positionIds["C1-A1-P01"],
  status: "QUARANTINE",
  notes: null,
  ...overrides,
});

beforeEach(async () => {
  t = await createTestDb({ positions: 2 });
  ({ stockItemId: itemId } = await registerStock(t.db, entry(), t.userId));
  [{ id: approverId }] = await t.db
    .insert(schema.users)
    .values({ name: "Gerente", email: "g@t.local", passwordHash: "x", role: "MANAGER" })
    .returning({ id: schema.users.id });
  const [med] = await t.db.select().from(schema.medications);
  ped = await pedidoDeTeste(t, med.id);
});
afterEach(() => t.cleanup());

const statusOf = async () =>
  (await t.db.query.stockItems.findFirst({ where: eq(schema.stockItems.id, itemId) }))?.status;
const statusMovements = () =>
  t.db.select().from(schema.stockMovements).where(eq(schema.stockMovements.type, "STATUS"));

describe("pedido de liberação", () => {
  it("quem pede não libera: o lote continua retido até a aprovação", async () => {
    const request = await requestRelease(
      t.db,
      { stockItemId: itemId, note: "Laudo do fornecedor conferido" },
      t.userId,
    );

    expect(await statusOf()).toBe("QUARANTINE");
    expect((await getPendingRequest(t.db, itemId))?.id).toBe(request.requestId);
    expect(await statusMovements()).toHaveLength(0);
    // Continua sem poder sair enquanto não for aprovado.
    await expect(
      withdrawStock(t.db, { orderId: ped, lines: [{ stockItemId: itemId, quantity: 1 }] }, t.userId),
    ).rejects.toBeInstanceOf(UnavailableStockError);
  });

  it("aprovação libera o lote, registra no histórico e permite a saída", async () => {
    const { requestId } = await requestRelease(
      t.db,
      { stockItemId: itemId, note: "Laudo do fornecedor conferido" },
      t.userId,
    );

    const result = await decideRelease(
      t.db,
      { requestId, decision: "APPROVE", note: "Conferido com o laudo" },
      approverId,
    );

    expect(result.approved).toBe(true);
    expect(await statusOf()).toBe("AVAILABLE");
    expect(await getPendingRequest(t.db, itemId)).toBeNull();

    const [movement] = await statusMovements();
    expect(movement.reason).toContain("Em quarentena → Disponível");
    expect(movement.reason).toContain("Laudo do fornecedor conferido");
    expect(movement.reason).toContain("Aprovado: Conferido com o laudo");
    expect(movement.userId).toBe(approverId);

    const [request] = await t.db.select().from(schema.releaseRequests);
    expect(request).toMatchObject({ status: "APPROVED", decidedBy: approverId });
    expect(request.decidedAt).toBeInstanceOf(Date);

    await withdrawStock(t.db, { orderId: ped, lines: [{ stockItemId: itemId, quantity: 1 }] }, t.userId);
    expect(
      (await t.db.query.stockItems.findFirst({ where: eq(schema.stockItems.id, itemId) }))?.quantity,
    ).toBe(49);
  });

  it("recusa mantém o lote retido e guarda quem recusou", async () => {
    const { requestId } = await requestRelease(t.db, { stockItemId: itemId, note: "Pode liberar" }, t.userId);
    const result = await decideRelease(
      t.db,
      { requestId, decision: "REJECT", note: "Falta o laudo" },
      approverId,
    );

    expect(result.approved).toBe(false);
    expect(await statusOf()).toBe("QUARANTINE");
    const [request] = await t.db.select().from(schema.releaseRequests);
    expect(request).toMatchObject({ status: "REJECTED", decisionNote: "Falta o laudo" });

    /**
     * A recusa também vira movimentação. Antes não virava, e isso só não doía
     * porque a tela de liberações guardava a lista das decididas. Sem esse
     * registro, uma recusa não apareceria em lugar nenhum do histórico.
     */
    const movimentacoes = await statusMovements();
    expect(movimentacoes).toHaveLength(1);
    expect(movimentacoes[0].reason).toContain("recusada");
    expect(movimentacoes[0].reason).toContain("Falta o laudo");
  });

  it("não aceita dois pedidos para o mesmo lote nem decidir duas vezes", async () => {
    const { requestId } = await requestRelease(t.db, { stockItemId: itemId, note: "Já conferido" }, t.userId);
    await expect(
      requestRelease(t.db, { stockItemId: itemId, note: "De novo" }, t.userId),
    ).rejects.toBeInstanceOf(StockStatusError);

    await decideRelease(t.db, { requestId, decision: "APPROVE" }, approverId);
    await expect(
      decideRelease(t.db, { requestId, decision: "REJECT" }, approverId),
    ).rejects.toBeInstanceOf(StockStatusError);
  });

  it("recusa pedido para lote que já está disponível", async () => {
    await changeStockStatus(
      t.db,
      { stockItemId: itemId, toStatus: "AVAILABLE", note: "Liberado pelo gerente" },
      approverId,
    );
    await expect(
      requestRelease(t.db, { stockItemId: itemId, note: "Liberar" }, t.userId),
    ).rejects.toBeInstanceOf(StockStatusError);
  });
});

describe("mudança direta de situação", () => {
  it("bloquear registra o motivo no histórico", async () => {
    await changeStockStatus(
      t.db,
      { stockItemId: itemId, toStatus: "BLOCKED", note: "Recall do fabricante" },
      t.userId,
    );

    expect(await statusOf()).toBe("BLOCKED");
    const [movement] = await statusMovements();
    expect(movement.reason).toBe("Em quarentena → Bloqueado: Recall do fabricante");
    expect(movement.quantity).toBe(50);
  });

  it("mudar a situação cancela o pedido pendente", async () => {
    await requestRelease(t.db, { stockItemId: itemId, note: "Pode liberar" }, t.userId);
    await changeStockStatus(
      t.db,
      { stockItemId: itemId, toStatus: "BLOCKED", note: "Chegou aviso de recall" },
      approverId,
    );

    expect(await getPendingRequest(t.db, itemId)).toBeNull();
    const [request] = await t.db.select().from(schema.releaseRequests);
    expect(request.status).toBe("REJECTED");
  });

  it("recusa mudar para a mesma situação", async () => {
    await expect(
      changeStockStatus(
        t.db,
        { stockItemId: itemId, toStatus: "QUARANTINE", note: "Sem mudança" },
        t.userId,
      ),
    ).rejects.toBeInstanceOf(StockStatusError);
  });

  it("exige motivo escrito", () => {
    const result = ChangeStatusSchema.safeParse({
      stockItemId: "x",
      toStatus: "AVAILABLE",
      note: "  ",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain("Escreva o motivo");
  });
});
