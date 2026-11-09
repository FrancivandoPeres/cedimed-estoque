import { sql } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { TestDb } from "./test-db";

/**
 * Pedido aberto com um item de quantidade folgada, gravado direto no banco.
 *
 * Toda saída precisa de um pedido. Os testes que tratam do estoque em si
 * (saldo, concorrência, lote retido) usam este atalho para não depender das
 * regras de montagem de pedido, que têm os testes delas em orders.test.ts.
 */
export async function pedidoDeTeste(
  t: TestDb,
  medicationId: string,
  { quantidade = 1_000_000 }: { quantidade?: number } = {},
) {
  const [cliente] = await t.db
    .insert(schema.customers)
    .values({ name: "Cliente de teste", searchName: `cliente de teste ${crypto.randomUUID()}` })
    .returning({ id: schema.customers.id });
  const [{ proximo }] = await t.db
    .select({ proximo: sql<number>`coalesce(max(${schema.orders.number}), 0)::int + 1` })
    .from(schema.orders);
  const [pedido] = await t.db
    .insert(schema.orders)
    .values({
      number: Number(proximo),
      customerId: cliente.id,
      createdBy: t.userId,
    })
    .returning({ id: schema.orders.id });
  await t.db.insert(schema.orderItems).values({ orderId: pedido.id, medicationId, quantity: quantidade });
  return pedido.id;
}
