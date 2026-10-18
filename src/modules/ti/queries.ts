import { and, count, countDistinct, desc, eq, gt, gte, isNotNull, lte, max, sql } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { batches, loginAttempts, medications, stockItems, stockMovements, suppliers, users } from "@/db/schema";
import { type ExpiryState, getExpiryState, worstExpiryState } from "@/modules/inventory/expiry";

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

export interface ParadoRanking {
  medicationId: string;
  name: string;
  code: string;
  /** Unidades que estão na prateleira agora. */
  emEstoque: number;
  /** Unidades que saíram no período — pode ser zero, e normalmente é. */
  saiu: number;
  /** Dias desde a última saída; null quando nunca saiu nada. */
  diasParado: number | null;
  /** Pior validade entre os lotes guardados: parado e vencendo é o pior caso. */
  validade: ExpiryState | null;
}

/**
 * O que está ocupando prateleira sem sair.
 *
 * Só entra quem tem estoque: um medicamento sem unidade nenhuma não está
 * parado, está acabado — e acabado é assunto do alerta de estoque baixo.
 *
 * O ranking é montado em duas consultas e cruzado aqui. Daria para fazer num
 * SQL só com subconsulta lateral, mas o catálogo é de centenas de itens, não
 * de milhões, e este jeito se lê sem precisar desenhar o plano de execução.
 */
export async function topParados(db: Db, dias: number, agora = new Date()): Promise<ParadoRanking[]> {
  const [emEstoque, saidas, ultimas] = await Promise.all([
    db
      .select({
        medicationId: medications.id,
        name: medications.name,
        code: medications.code,
        units: sql<number>`sum(${stockItems.quantity})::int`,
        /** A validade mais apertada entre os lotes guardados. */
        validades: sql<string[]>`array_agg(distinct ${batches.expiryDate})`,
      })
      .from(stockItems)
      .innerJoin(batches, eq(batches.id, stockItems.batchId))
      .innerJoin(medications, eq(medications.id, batches.medicationId))
      .where(and(gt(stockItems.quantity, 0), eq(medications.active, true)))
      .groupBy(medications.id, medications.name, medications.code),

    db
      .select({
        medicationId: batches.medicationId,
        units: sql<number>`sum(${stockMovements.quantity})::int`,
      })
      .from(stockMovements)
      .innerJoin(batches, eq(batches.id, stockMovements.batchId))
      .where(
        and(eq(stockMovements.type, "EXIT"), gte(stockMovements.createdAt, desde(dias, agora))),
      )
      .groupBy(batches.medicationId),

    db
      .select({ medicationId: batches.medicationId, quando: max(stockMovements.createdAt) })
      .from(stockMovements)
      .innerJoin(batches, eq(batches.id, stockMovements.batchId))
      .where(eq(stockMovements.type, "EXIT"))
      .groupBy(batches.medicationId),
  ]);

  const saiuPor = new Map(saidas.map((s) => [s.medicationId, s.units]));
  const ultimaPor = new Map(ultimas.map((u) => [u.medicationId, u.quando]));
  const dia = 24 * 60 * 60 * 1000;

  return emEstoque
    .map((item) => {
      const ultima = ultimaPor.get(item.medicationId);
      return {
        medicationId: item.medicationId,
        name: item.name,
        code: item.code,
        emEstoque: item.units,
        saiu: saiuPor.get(item.medicationId) ?? 0,
        diasParado: ultima ? Math.floor((agora.getTime() - ultima.getTime()) / dia) : null,
        validade: piorValidade(item.validades, agora),
      };
    })
    /* Menos saída primeiro; empatado, quem ocupa mais prateleira pesa mais. */
    .sort((a, b) => a.saiu - b.saiu || b.emEstoque - a.emEstoque)
    .slice(0, 5);
}

function piorValidade(datas: string[] | null, agora: Date): ExpiryState | null {
  const validas = (datas ?? []).filter(Boolean);
  if (validas.length === 0) return null;
  return worstExpiryState(validas.map((d) => getExpiryState(d, agora)));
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
