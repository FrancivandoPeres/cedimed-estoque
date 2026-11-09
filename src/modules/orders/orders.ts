import { and, eq, gte, lt, ne, type SQL, sql } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import {
  batches,
  customers,
  medications,
  orderEvents,
  orderItems,
  orders,
  positions,
  stockItems,
  stockMovements,
} from "@/db/schema";
import { todayIso } from "@/modules/inventory/expiry";
import { cleanMedicationName, medicationSearchName } from "@/modules/inventory/medication-name";
import { formatNumber } from "@/lib/format";
import type { NovoPedidoInput } from "./order-schema";

type Db = typeof Database;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Conexao = Db | Tx;

/** Regra do pedido que impede a ação; a mensagem vai direto para a tela. */
export class PedidoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PedidoError";
  }
}

/**
 * Trava o pedido até o fim da transação. Duas pessoas mexendo no mesmo pedido
 * ao mesmo tempo (uma separando, outra concluindo) passam uma de cada vez —
 * sem isso, dava para concluir um pedido no meio de uma separação.
 */
export async function travarPedido(tx: Conexao, orderId: string) {
  const [pedido] = await tx
    .select({ id: orders.id, number: orders.number, status: orders.status })
    .from(orders)
    .where(eq(orders.id, orderId))
    .for("update");
  if (!pedido) throw new PedidoError("Pedido não encontrado. Atualize a página.");
  return pedido;
}

export function exigirAberto(pedido: { number: number; status: string }) {
  if (pedido.status === "DONE") throw new PedidoError(`O pedido nº ${pedido.number} já foi concluído.`);
  if (pedido.status === "CANCELED") throw new PedidoError(`O pedido nº ${pedido.number} foi cancelado.`);
}

/** Quanto de cada medicamento já saiu para este pedido. */
export async function separadoPorMedicamento(conexao: Conexao, orderId: string) {
  const linhas = await conexao
    .select({
      medicationId: batches.medicationId,
      total: sql<number>`coalesce(sum(${stockMovements.quantity}), 0)::int`,
    })
    .from(stockMovements)
    .innerJoin(batches, eq(batches.id, stockMovements.batchId))
    .where(and(eq(stockMovements.orderId, orderId), eq(stockMovements.type, "EXIT")))
    .groupBy(batches.medicationId);
  return new Map(linhas.map((l) => [l.medicationId, Number(l.total)]));
}

export interface Disponibilidade {
  /** Liberadas e dentro da validade: o que pode ir para um cliente. */
  liberadas: number;
  /** Liberadas, mas vencidas: não vão para cliente. */
  vencidas: number;
  /** Em quarentena ou bloqueadas. */
  retidas: number;
  /** Prometidas a outros pedidos abertos e ainda não separadas. */
  reservadas: number;
  /** O que ainda dá para prometer: liberadas menos reservadas. */
  disponivel: number;
}

/**
 * Quanto de um medicamento ainda pode entrar num pedido. Conta só o que pode
 * de fato ser entregue — lote liberado e dentro da validade — e desconta o
 * que outros pedidos abertos já esperam: a mesma caixa não é prometida a dois
 * clientes.
 */
export async function disponibilidadeParaPedido(
  conexao: Conexao,
  medicationId: string,
  { exceto, hoje = todayIso() }: { exceto?: string; hoje?: string } = {},
): Promise<Disponibilidade> {
  const estoque = async (onde: SQL | undefined) => {
    const [linha] = await conexao
      .select({ total: sql<number>`coalesce(sum(${stockItems.quantity}), 0)::int` })
      .from(stockItems)
      .innerJoin(batches, eq(batches.id, stockItems.batchId))
      .where(and(eq(batches.medicationId, medicationId), onde));
    return Number(linha?.total ?? 0);
  };

  const liberadas = await estoque(and(eq(stockItems.status, "AVAILABLE"), gte(batches.expiryDate, hoje)));
  const vencidas = await estoque(and(eq(stockItems.status, "AVAILABLE"), lt(batches.expiryDate, hoje)));
  const retidas = await estoque(ne(stockItems.status, "AVAILABLE"));

  const pedidos = await conexao
    .select({ orderId: orderItems.orderId, quantity: orderItems.quantity })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(
      and(
        eq(orderItems.medicationId, medicationId),
        eq(orders.status, "OPEN"),
        exceto ? ne(orders.id, exceto) : undefined,
      ),
    );
  let reservadas = 0;
  for (const p of pedidos) {
    const separadas = (await separadoPorMedicamento(conexao, p.orderId)).get(medicationId) ?? 0;
    reservadas += Math.max(0, p.quantity - separadas);
  }

  return { liberadas, vencidas, retidas, reservadas, disponivel: Math.max(0, liberadas - reservadas) };
}

/** A frase que explica por que não cabe: o que não conta, e o que já está prometido. */
export function explicarDisponibilidade(nome: string, d: Disponibilidade): string {
  const fora: string[] = [];
  if (d.vencidas > 0) fora.push(`${formatNumber(d.vencidas)} vencidas`);
  if (d.retidas > 0) fora.push(`${formatNumber(d.retidas)} retidas`);
  const partes = [
    fora.length > 0 ? `${fora.join(" e ")} não podem ir para cliente` : null,
    d.reservadas > 0 ? `${formatNumber(d.reservadas)} já estão reservadas para outros pedidos abertos` : null,
  ].filter(Boolean);
  const base =
    d.disponivel === 0
      ? `Não há ${nome} disponível para pedido agora`
      : `Só há ${formatNumber(d.disponivel)} unidades de ${nome} disponíveis para pedido`;
  return partes.length > 0 ? `${base}: ${partes.join("; ")}.` : `${base}.`;
}

/**
 * Abre um pedido. O cliente é reaproveitado quando já existe — pelo CPF/CNPJ,
 * se informado; senão, pelo nome (sem acento e sem caixa) de um cliente sem
 * documento. Telefone e documento que faltavam no cadastro são completados.
 */
export async function criarPedido(database: Db, input: NovoPedidoInput, userId: string) {
  return database.transaction(async (tx) => {
    const nome = cleanMedicationName(input.customerName);
    const chave = medicationSearchName(nome);

    let cliente: typeof customers.$inferSelect | undefined =
      (input.customerDocument
        ? (await tx.select().from(customers).where(eq(customers.document, input.customerDocument)))[0]
        : undefined) ??
      (await tx.select().from(customers).where(eq(customers.searchName, chave)).limit(1))[0];

    // Mesmo nome, documento diferente: são duas pessoas.
    if (cliente && input.customerDocument && cliente.document && cliente.document !== input.customerDocument) {
      cliente = undefined;
    }

    if (cliente) {
      const completar: Partial<typeof customers.$inferInsert> = {};
      if (!cliente.document && input.customerDocument) completar.document = input.customerDocument;
      if (!cliente.phone && input.customerPhone) completar.phone = input.customerPhone;
      if (Object.keys(completar).length > 0) {
        await tx.update(customers).set(completar).where(eq(customers.id, cliente.id));
      }
    } else {
      [cliente] = await tx
        .insert(customers)
        .values({
          name: nome,
          searchName: chave,
          document: input.customerDocument ?? null,
          phone: input.customerPhone ?? null,
        })
        .returning();
    }

    // Número sequencial: a trava garante que dois pedidos abertos no mesmo
    // instante não peguem o mesmo número.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('orders_number'))`);
    const [{ proximo }] = await tx
      .select({ proximo: sql<number>`coalesce(max(${orders.number}), 0)::int + 1` })
      .from(orders);

    const [pedido] = await tx
      .insert(orders)
      .values({
        number: Number(proximo),
        customerId: cliente.id,
        notes: input.notes ?? null,
        createdBy: userId,
      })
      .returning({ id: orders.id, number: orders.number });

    await tx.insert(orderEvents).values({
      orderId: pedido.id,
      type: "CREATED",
      detail: `Cliente: ${cliente.name}`,
      userId,
    });

    return pedido;
  });
}

/** Acrescenta um medicamento ao pedido aberto. */
export async function adicionarItem(
  database: Db,
  orderId: string,
  item: { medicationId: string; quantity: number },
  userId: string,
) {
  return database.transaction(async (tx) => {
    const pedido = await travarPedido(tx, orderId);
    exigirAberto(pedido);
    // Uma reserva por vez para o mesmo medicamento: dois pedidos colocando o
    // mesmo remédio ao mesmo tempo não prometem a mesma caixa.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"pedido-med:" + item.medicationId}))`);

    const [medicamento] = await tx
      .select({ id: medications.id, name: medications.name })
      .from(medications)
      .where(eq(medications.id, item.medicationId));
    if (!medicamento) throw new PedidoError("Medicamento não encontrado. Escolha um da lista.");

    const [existente] = await tx
      .select({ id: orderItems.id })
      .from(orderItems)
      .where(and(eq(orderItems.orderId, orderId), eq(orderItems.medicationId, item.medicationId)));
    if (existente) {
      throw new PedidoError(
        `${medicamento.name} já está no pedido. Para mudar a quantidade, tire o item e coloque de novo.`,
      );
    }

    // Não se promete o que não há: só lote liberado, dentro da validade, e
    // ainda não reservado para outro pedido aberto.
    const disponibilidade = await disponibilidadeParaPedido(tx, item.medicationId, { exceto: orderId });
    if (item.quantity > disponibilidade.disponivel) {
      throw new PedidoError(explicarDisponibilidade(medicamento.name, disponibilidade));
    }

    await tx.insert(orderItems).values({ orderId, medicationId: item.medicationId, quantity: item.quantity });
    await tx.insert(orderEvents).values({
      orderId,
      type: "ITEM_ADDED",
      detail: `${medicamento.name} — ${formatNumber(item.quantity)} unidades`,
      userId,
    });
  });
}

/** Tira um item do pedido aberto — só enquanto nada dele foi separado. */
export async function removerItem(database: Db, orderId: string, itemId: string, userId: string) {
  return database.transaction(async (tx) => {
    const pedido = await travarPedido(tx, orderId);
    exigirAberto(pedido);

    const [item] = await tx
      .select({ id: orderItems.id, medicationId: orderItems.medicationId, quantity: orderItems.quantity, name: medications.name })
      .from(orderItems)
      .innerJoin(medications, eq(medications.id, orderItems.medicationId))
      .where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, orderId)));
    if (!item) throw new PedidoError("Item não encontrado. Atualize a página.");

    const separado = (await separadoPorMedicamento(tx, orderId)).get(item.medicationId) ?? 0;
    if (separado > 0) {
      throw new PedidoError(
        `Já saíram ${formatNumber(separado)} unidades de ${item.name} para este pedido. Item com separação não pode ser tirado.`,
      );
    }

    await tx.delete(orderItems).where(eq(orderItems.id, itemId));
    await tx.insert(orderEvents).values({
      orderId,
      type: "ITEM_REMOVED",
      detail: `${item.name} — ${formatNumber(item.quantity)} unidades`,
      userId,
    });
  });
}

/**
 * Fecha o pedido. Precisa de pelo menos uma separação — pedido sem nada
 * separado se cancela, não se conclui. Item que não saiu inteiro fica
 * registrado como incompleto no histórico.
 */
export async function concluirPedido(database: Db, orderId: string, userId: string) {
  return database.transaction(async (tx) => {
    const pedido = await travarPedido(tx, orderId);
    exigirAberto(pedido);

    const itens = await tx
      .select({ medicationId: orderItems.medicationId, quantity: orderItems.quantity, name: medications.name })
      .from(orderItems)
      .innerJoin(medications, eq(medications.id, orderItems.medicationId))
      .where(eq(orderItems.orderId, orderId));
    const separado = await separadoPorMedicamento(tx, orderId);
    const total = [...separado.values()].reduce((a, b) => a + b, 0);
    if (total === 0) {
      throw new PedidoError("Nada foi separado para este pedido ainda. Separe os itens, ou cancele o pedido.");
    }

    const incompletos = itens
      .map((i) => ({ ...i, faltam: i.quantity - (separado.get(i.medicationId) ?? 0) }))
      .filter((i) => i.faltam > 0);

    await tx
      .update(orders)
      .set({ status: "DONE", closedBy: userId, closedAt: new Date() })
      .where(eq(orders.id, orderId));
    await tx.insert(orderEvents).values({
      orderId,
      type: "DONE",
      detail:
        incompletos.length === 0
          ? "Todos os itens separados."
          : `Concluído com itens incompletos: ${incompletos
              .map((i) => `${i.name} (faltaram ${formatNumber(i.faltam)})`)
              .join("; ")}.`,
      userId,
    });
  });
}

/**
 * Cancela o pedido aberto. O que já tinha sido separado volta ao estoque: cada
 * separação devolve as unidades ao mesmo lote, na mesma posição de onde
 * saíram, e vira uma movimentação de devolução no histórico. Tudo numa
 * transação — ou volta tudo, ou nada muda.
 */
export async function cancelarPedido(database: Db, orderId: string, reason: string, userId: string) {
  return database.transaction(async (tx) => {
    const pedido = await travarPedido(tx, orderId);
    exigirAberto(pedido);

    const saidas = await tx
      .select({
        batchId: stockMovements.batchId,
        positionId: stockMovements.fromPositionId,
        positionCode: positions.code,
        quantity: stockMovements.quantity,
        medicationId: batches.medicationId,
      })
      .from(stockMovements)
      .innerJoin(batches, eq(batches.id, stockMovements.batchId))
      .leftJoin(positions, eq(positions.id, stockMovements.fromPositionId))
      .where(and(eq(stockMovements.orderId, orderId), eq(stockMovements.type, "EXIT")))
      .orderBy(stockMovements.createdAt);

    let devolvidas = 0;
    const medicamentos = new Set<string>();
    for (const saida of saidas) {
      if (!saida.positionId) {
        throw new PedidoError("Uma separação deste pedido não tem a posição de origem. Fale com o responsável pelo sistema.");
      }
      // Mesmo lote, mesma posição: soma no que está lá, ou recria o registro.
      const [atual] = await tx
        .select({ id: stockItems.id, quantity: stockItems.quantity })
        .from(stockItems)
        .where(and(eq(stockItems.batchId, saida.batchId), eq(stockItems.positionId, saida.positionId)))
        .for("update");
      const antes = atual?.quantity ?? 0;
      if (atual) {
        await tx
          .update(stockItems)
          .set({ quantity: sql`${stockItems.quantity} + ${saida.quantity}` })
          .where(eq(stockItems.id, atual.id));
      } else {
        await tx
          .insert(stockItems)
          .values({ batchId: saida.batchId, positionId: saida.positionId, quantity: saida.quantity });
      }
      await tx.insert(stockMovements).values({
        type: "RETURN",
        batchId: saida.batchId,
        toPositionId: saida.positionId,
        quantity: saida.quantity,
        quantityBefore: antes,
        quantityAfter: antes + saida.quantity,
        reason: `Pedido nº ${pedido.number} cancelado: ${reason}`,
        userId,
        orderId,
      });
      devolvidas += saida.quantity;
      medicamentos.add(saida.medicationId);
    }
    // Produto que tinha zerado volta a aparecer como ativo.
    for (const medicationId of medicamentos) {
      await tx.update(medications).set({ active: true }).where(eq(medications.id, medicationId));
    }

    await tx
      .update(orders)
      .set({ status: "CANCELED", closedBy: userId, closedAt: new Date(), cancelReason: reason })
      .where(eq(orders.id, orderId));
    await tx.insert(orderEvents).values({
      orderId,
      type: "CANCELED",
      detail:
        devolvidas > 0
          ? `${reason} — ${formatNumber(devolvidas)} unidades voltaram ao estoque, nas posições de onde saíram.`
          : reason,
      userId,
    });
    return { devolvidas };
  });
}
