import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  ilike,
  max,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db/client";
import { treatmentNameSql } from "@/db/sql";
import {
  batches,
  customers,
  medications,
  orderEvents,
  orderItems,
  orders,
  type OrderStatus,
  positions,
  stockMovements,
  users,
} from "@/db/schema";
import { medicationSearchName } from "@/modules/inventory/medication-name";
import { digits } from "./order-schema";
import { separadoPorMedicamento } from "./orders";

const criador = alias(users, "criador");
const fechador = alias(users, "fechador");

export interface PedidoResumo {
  id: string;
  number: number;
  status: OrderStatus;
  createdAt: Date;
  closedAt: Date | null;
  customerName: string;
  createdByName: string;
  itens: number;
  pedidas: number;
  separadas: number;
}

/** Pedidos, os mais novos primeiro. Abertos são o que a equipe precisa ver. */
export async function listarPedidos(
  status?: OrderStatus,
  { customerId }: { customerId?: string } = {},
): Promise<PedidoResumo[]> {
  const pedidas = db
    .select({
      orderId: orderItems.orderId,
      itens: count().as("itens"),
      pedidas: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`.as(
        "pedidas",
      ),
    })
    .from(orderItems)
    .groupBy(orderItems.orderId)
    .as("pedidas");
  const separadas = db
    .select({
      orderId: stockMovements.orderId,
      separadas:
        sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int`.as(
          "separadas",
        ),
    })
    .from(stockMovements)
    .where(eq(stockMovements.type, "EXIT"))
    .groupBy(stockMovements.orderId)
    .as("separadas");

  const linhas = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      createdAt: orders.createdAt,
      closedAt: orders.closedAt,
      customerName: customers.name,
      createdByName: treatmentNameSql(criador.name, criador.displayName),
      itens: pedidas.itens,
      pedidas: pedidas.pedidas,
      separadas: separadas.separadas,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .innerJoin(criador, eq(criador.id, orders.createdBy))
    .leftJoin(pedidas, eq(pedidas.orderId, orders.id))
    .leftJoin(separadas, eq(separadas.orderId, orders.id))
    .where(
      and(
        status ? eq(orders.status, status) : undefined,
        customerId ? eq(orders.customerId, customerId) : undefined,
      ),
    )
    .orderBy(desc(orders.number))
    .limit(200);

  return linhas.map((l) => ({
    ...l,
    itens: Number(l.itens ?? 0),
    pedidas: Number(l.pedidas ?? 0),
    separadas: Number(l.separadas ?? 0),
  }));
}

export interface PedidoParaSeparar {
  id: string;
  numero: number;
  cliente: string;
  /**
   * Quanto deste medicamento o pedido ainda espera; `null` quando ele ainda
   * não está no pedido — ao separar, entra com a quantidade separada.
   */
  faltam: number | null;
}

/**
 * Pedidos abertos, para a janela de separação perguntar "para qual pedido?"
 * no mapa, na pesquisa e nos medicamentos. Os que já pedem este medicamento
 * vêm primeiro; depois os demais. Dentro de cada grupo, o mais antigo antes.
 * Pedido que já recebeu todo este medicamento fica de fora.
 */
export async function pedidosParaSeparar(
  medicationId: string,
): Promise<PedidoParaSeparar[]> {
  const linhas = await db
    .select({
      id: orders.id,
      numero: orders.number,
      cliente: customers.name,
      quantity: orderItems.quantity,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .leftJoin(
      orderItems,
      and(
        eq(orderItems.orderId, orders.id),
        eq(orderItems.medicationId, medicationId),
      ),
    )
    .where(eq(orders.status, "OPEN"))
    .orderBy(asc(orders.number));

  const resultado: PedidoParaSeparar[] = [];
  for (const l of linhas) {
    let faltam: number | null = null;
    if (l.quantity != null) {
      const separadas =
        (await separadoPorMedicamento(db, l.id)).get(medicationId) ?? 0;
      faltam = l.quantity - separadas;
      if (faltam <= 0) continue;
    }
    resultado.push({ id: l.id, numero: l.numero, cliente: l.cliente, faltam });
  }
  return resultado.sort(
    (a, b) => Number(a.faltam === null) - Number(b.faltam === null),
  );
}

export async function contarPedidosAbertos() {
  const [{ total }] = await db
    .select({ total: count() })
    .from(orders)
    .where(eq(orders.status, "OPEN"));
  return Number(total);
}

/** Tudo de um pedido: cliente, itens com o quanto já saiu, as saídas e o histórico. */
export async function detalhePedido(id: string) {
  const [pedido] = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      notes: orders.notes,
      createdAt: orders.createdAt,
      closedAt: orders.closedAt,
      cancelReason: orders.cancelReason,
      createdByName: treatmentNameSql(criador.name, criador.displayName),
      closedByName: sql<
        string | null
      >`case when ${fechador.id} is null then null else ${treatmentNameSql(fechador.name, fechador.displayName)} end`,
      customer: {
        id: customers.id,
        name: customers.name,
        document: customers.document,
        phone: customers.phone,
      },
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .innerJoin(criador, eq(criador.id, orders.createdBy))
    .leftJoin(fechador, eq(fechador.id, orders.closedBy))
    .where(eq(orders.id, id));
  if (!pedido) return null;

  const [linhasItens, separado, saidas, eventos] = await Promise.all([
    db
      .select({
        id: orderItems.id,
        medicationId: orderItems.medicationId,
        name: medications.name,
        code: medications.code,
        quantity: orderItems.quantity,
      })
      .from(orderItems)
      .innerJoin(medications, eq(medications.id, orderItems.medicationId))
      .where(eq(orderItems.orderId, id))
      .orderBy(asc(orderItems.createdAt)),
    separadoPorMedicamento(db, id),
    db
      .select({
        id: stockMovements.id,
        createdAt: stockMovements.createdAt,
        quantity: stockMovements.quantity,
        medicationName: medications.name,
        batchNumber: batches.batchNumber,
        expiryDate: batches.expiryDate,
        positionCode: positions.code,
        userName: treatmentNameSql(users.name, users.displayName),
      })
      .from(stockMovements)
      .innerJoin(batches, eq(batches.id, stockMovements.batchId))
      .innerJoin(medications, eq(medications.id, batches.medicationId))
      .innerJoin(users, eq(users.id, stockMovements.userId))
      .leftJoin(positions, eq(positions.id, stockMovements.fromPositionId))
      .where(
        and(eq(stockMovements.orderId, id), eq(stockMovements.type, "EXIT")),
      )
      .orderBy(asc(stockMovements.createdAt)),
    db
      .select({
        id: orderEvents.id,
        type: orderEvents.type,
        detail: orderEvents.detail,
        createdAt: orderEvents.createdAt,
        userName: treatmentNameSql(users.name, users.displayName),
      })
      .from(orderEvents)
      .innerJoin(users, eq(users.id, orderEvents.userId))
      .where(eq(orderEvents.orderId, id))
      .orderBy(asc(orderEvents.createdAt)),
  ]);

  const itens = linhasItens.map((i) => {
    const separadas = separado.get(i.medicationId) ?? 0;
    return { ...i, separadas, faltam: Math.max(0, i.quantity - separadas) };
  });

  return { ...pedido, itens, saidas, eventos };
}

export type DetalhePedido = NonNullable<
  Awaited<ReturnType<typeof detalhePedido>>
>;

/** Clientes já cadastrados, para o campo sugerir enquanto se digita. */
export async function listarClientes() {
  return db
    .select({
      name: customers.name,
      document: customers.document,
      phone: customers.phone,
    })
    .from(customers)
    .orderBy(asc(customers.name))
    .limit(500);
}

export interface ClienteResumo {
  id: string;
  name: string;
  document: string | null;
  phone: string | null;
  pedidos: number;
  abertos: number;
  concluidos: number;
  cancelados: number;
  recebidas: number;
  ultimoPedido: Date | null;
  /** Situação do pedido mais recente: o cartão diz se ele terminou, foi cancelado ou segue aberto. */
  ultimoStatus: OrderStatus | null;
}

/**
 * Clientes, com o resumo do que cada um já pediu e recebeu.
 *
 * A busca acha pelo nome (sem acento e sem caixa), pelo CPF/CNPJ e também pelo
 * número de lote: "quem recebeu o lote L8557X?" é a pergunta do dia em que um
 * lote precisa ser recolhido.
 */
export async function listarClientesResumo(
  busca = "",
): Promise<ClienteResumo[]> {
  const termo = busca.trim();
  const numeros = digits(termo);

  const porLote = exists(
    db
      .select({ um: sql`1` })
      .from(stockMovements)
      .innerJoin(orders, eq(orders.id, stockMovements.orderId))
      .innerJoin(batches, eq(batches.id, stockMovements.batchId))
      .where(
        and(
          eq(orders.customerId, customers.id),
          eq(stockMovements.type, "EXIT"),
          ilike(batches.batchNumber, `%${termo}%`),
        ),
      ),
  );

  const filtro = termo
    ? or(
        ilike(customers.searchName, `%${medicationSearchName(termo)}%`),
        numeros.length >= 3
          ? ilike(customers.document, `%${numeros}%`)
          : undefined,
        porLote,
      )
    : undefined;

  const pedidosPorCliente = db
    .select({
      customerId: orders.customerId,
      pedidos: count().as("pedidos"),
      abertos:
        sql<number>`count(*) filter (where ${orders.status} = 'OPEN')::int`.as(
          "abertos",
        ),
      concluidos:
        sql<number>`count(*) filter (where ${orders.status} = 'DONE')::int`.as(
          "concluidos",
        ),
      cancelados:
        sql<number>`count(*) filter (where ${orders.status} = 'CANCELED')::int`.as(
          "cancelados",
        ),
      ultimo: max(orders.createdAt).as("ultimo"),
      ultimoStatus:
        sql<OrderStatus>`(array_agg(${orders.status} order by ${orders.number} desc))[1]`.as(
          "ultimo_status",
        ),
    })
    .from(orders)
    .groupBy(orders.customerId)
    .as("pc");
  const recebidoPorCliente = db
    .select({
      customerId: orders.customerId,
      recebidas:
        sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int`.as(
          "recebidas",
        ),
    })
    .from(stockMovements)
    .innerJoin(orders, eq(orders.id, stockMovements.orderId))
    // Recebido é o que foi entregue: só pedido concluído conta. Aberto ainda
    // está sendo separado; cancelado devolveu tudo ao estoque.
    .where(and(eq(stockMovements.type, "EXIT"), eq(orders.status, "DONE")))
    .groupBy(orders.customerId)
    .as("rc");

  const linhas = await db
    .select({
      id: customers.id,
      name: customers.name,
      document: customers.document,
      phone: customers.phone,
      pedidos: pedidosPorCliente.pedidos,
      abertos: pedidosPorCliente.abertos,
      concluidos: pedidosPorCliente.concluidos,
      cancelados: pedidosPorCliente.cancelados,
      ultimoPedido: pedidosPorCliente.ultimo,
      ultimoStatus: pedidosPorCliente.ultimoStatus,
      recebidas: recebidoPorCliente.recebidas,
    })
    .from(customers)
    .leftJoin(pedidosPorCliente, eq(pedidosPorCliente.customerId, customers.id))
    .leftJoin(
      recebidoPorCliente,
      eq(recebidoPorCliente.customerId, customers.id),
    )
    .where(filtro)
    .orderBy(asc(customers.name))
    .limit(300);

  return linhas.map((l) => ({
    ...l,
    pedidos: Number(l.pedidos ?? 0),
    abertos: Number(l.abertos ?? 0),
    concluidos: Number(l.concluidos ?? 0),
    cancelados: Number(l.cancelados ?? 0),
    ultimoStatus: l.ultimoStatus ?? null,
    recebidas: Number(l.recebidas ?? 0),
    ultimoPedido: l.ultimoPedido ? new Date(l.ultimoPedido) : null,
  }));
}

/** A ficha do cliente: contato, todos os pedidos e cada lote que ele recebeu. */
export async function detalheCliente(id: string) {
  const [cliente] = await db
    .select()
    .from(customers)
    .where(eq(customers.id, id));
  if (!cliente) return null;

  const [pedidos, recebido] = await Promise.all([
    listarPedidos(undefined, { customerId: id }),
    db
      .select({
        id: stockMovements.id,
        createdAt: stockMovements.createdAt,
        quantity: stockMovements.quantity,
        medicationName: medications.name,
        medicationCode: medications.code,
        batchNumber: batches.batchNumber,
        expiryDate: batches.expiryDate,
        orderId: orders.id,
        orderNumber: orders.number,
        userName: treatmentNameSql(users.name, users.displayName),
      })
      .from(stockMovements)
      .innerJoin(orders, eq(orders.id, stockMovements.orderId))
      .innerJoin(batches, eq(batches.id, stockMovements.batchId))
      .innerJoin(medications, eq(medications.id, batches.medicationId))
      .innerJoin(users, eq(users.id, stockMovements.userId))
      // Só pedido concluído conta como recebido.
      .where(
        and(
          eq(orders.customerId, id),
          eq(stockMovements.type, "EXIT"),
          eq(orders.status, "DONE"),
        ),
      )
      .orderBy(desc(stockMovements.createdAt)),
  ]);

  return { cliente, pedidos, recebido };
}
