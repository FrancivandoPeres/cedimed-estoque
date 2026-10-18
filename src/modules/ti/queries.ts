import { and, count, countDistinct, desc, eq, gt, gte, isNotNull, lte, sql } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import {
  batches,
  loginAttempts,
  medications,
  stockMovements,
  suppliers,
  users,
} from "@/db/schema";

type Db = typeof Database;

/**
 * Os números da tela da T.I.
 *
 * A pergunta que a tela responde é "como o galpão se moveu e o que mudou nas
 * contas". Cada consulta aqui é um pedaço dessa resposta, e nenhuma delas
 * repete o que o Painel já mostra — lá é o dia a dia de quem opera, aqui é a
 * visão de quem administra.
 */

/** Janelas oferecidas na tela. 30 dias é o mês corrente; 90 pega a sazonalidade. */
export const PERIODOS = [30, 90] as const;
export type Periodo = (typeof PERIODOS)[number];

export function isPeriodo(valor: unknown): valor is Periodo {
  return PERIODOS.includes(Number(valor) as Periodo);
}

export function desde(dias: number, agora: Date = new Date()): Date {
  const d = new Date(agora);
  d.setDate(d.getDate() - dias);
  return d;
}

export interface SaidaRanking {
  medicationId: string;
  name: string;
  code: string;
  /** Unidades que saíram no período. */
  units: number;
  /** Quantas vezes alguém deu saída — volume não é o mesmo que frequência. */
  vezes: number;
}

/**
 * Os cinco medicamentos que mais movimentaram no período, numa direção.
 *
 * Entrada e saída são a mesma pergunta virada para lados opostos, então são a
 * mesma consulta. Cada ranking tem a própria escala: comparar o comprimento
 * de uma barra de entrada com uma de saída não significa nada, e por isso os
 * dois blocos ficam separados, cada um com os seus números escritos.
 */
async function topPorTipo(
  db: Db,
  tipo: "ENTRY" | "EXIT",
  dias: number,
  agora: Date,
): Promise<SaidaRanking[]> {
  return db
    .select({
      medicationId: medications.id,
      name: medications.name,
      code: medications.code,
      units: sql<number>`sum(${stockMovements.quantity})::int`,
      vezes: count(stockMovements.id),
    })
    .from(stockMovements)
    .innerJoin(batches, eq(batches.id, stockMovements.batchId))
    .innerJoin(medications, eq(medications.id, batches.medicationId))
    .where(and(eq(stockMovements.type, tipo), gte(stockMovements.createdAt, desde(dias, agora))))
    .groupBy(medications.id, medications.name, medications.code)
    .orderBy(desc(sql`sum(${stockMovements.quantity})`))
    .limit(5);
}

/** O que mais saiu no período, do maior para o menor. */
export function topSaidas(db: Db, dias: number, agora = new Date()): Promise<SaidaRanking[]> {
  return topPorTipo(db, "EXIT", dias, agora);
}

/** O que mais entrou no período — o outro lado da porta do galpão. */
export function topEntradas(db: Db, dias: number, agora = new Date()): Promise<SaidaRanking[]> {
  return topPorTipo(db, "ENTRY", dias, agora);
}

export interface FornecedorRanking {
  supplierId: string;
  name: string;
  cnpj: string;
  /** Notas fiscais distintas no período: comprar mais vezes. */
  notas: number;
  /** Medicamentos diferentes que vieram nessas notas: nota mais cheia. */
  produtos: number;
  /** Unidades recebidas ao todo. */
  units: number;
}

/**
 * De quem mais se comprou no período.
 *
 * Fornecedor grande é quem manda nota com frequência E com muita coisa
 * dentro — as duas pernas, não uma. Por isso a ordem é notas, depois produtos
 * diferentes, depois unidades: quem vende toda semana ganha de quem mandou
 * uma carga grande uma vez só, mas entre dois de mesma frequência vence a
 * nota mais cheia.
 *
 * As três medidas aparecem na tela juntas, porque o ranking esconde a
 * diferença entre elas e quem decide compra precisa ver as três.
 */
export async function topFornecedores(
  db: Db,
  dias: number,
  agora = new Date(),
): Promise<FornecedorRanking[]> {
  return db
    .select({
      supplierId: suppliers.id,
      name: suppliers.name,
      cnpj: suppliers.cnpj,
      notas: countDistinct(batches.invoiceId),
      produtos: countDistinct(batches.medicationId),
      units: sql<number>`sum(${stockMovements.quantity})::int`,
    })
    .from(stockMovements)
    .innerJoin(batches, eq(batches.id, stockMovements.batchId))
    .innerJoin(suppliers, eq(suppliers.id, batches.supplierId))
    .where(and(eq(stockMovements.type, "ENTRY"), gte(stockMovements.createdAt, desde(dias, agora))))
    .groupBy(suppliers.id, suppliers.name, suppliers.cnpj)
    .orderBy(
      desc(countDistinct(batches.invoiceId)),
      desc(countDistinct(batches.medicationId)),
      desc(sql`sum(${stockMovements.quantity})`),
    )
    .limit(5);
}

export interface ContasResumo {
  ativas: number;
  /** Cadastrados que nunca entraram: acesso criado e nunca usado. */
  nuncaEntraram: number;
  /** Sem entrar há 30 dias ou mais: candidato a desativar. */
  parados: number;
  /** Travados pelo limite de tentativas agora. */
  travados: number;
}

/** O estado das contas — a parte do galpão que é da T.I. e de mais ninguém. */
export async function resumoDasContas(db: Db, agora = new Date()): Promise<ContasResumo> {
  const trintaDias = desde(30, agora);

  const [[ativas], [nunca], [parados], [travados]] = await Promise.all([
    db.select({ n: count() }).from(users).where(eq(users.active, true)),
    db
      .select({ n: count() })
      .from(users)
      .where(and(eq(users.active, true), sql`${users.lastLoginAt} is null`)),
    db
      .select({ n: count() })
      .from(users)
      .where(and(eq(users.active, true), isNotNull(users.lastLoginAt), lte(users.lastLoginAt, trintaDias))),
    db.select({ n: count() }).from(loginAttempts).where(gt(loginAttempts.blockedUntil, agora)),
  ]);

  return {
    ativas: ativas.n,
    nuncaEntraram: nunca.n,
    parados: parados.n,
    travados: travados.n,
  };
}
