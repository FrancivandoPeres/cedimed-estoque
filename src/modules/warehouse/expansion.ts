import { and, asc, count, eq, inArray, or } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import {
  corridors,
  levels,
  positions,
  stockItems,
  stockMovements,
  structureEvents,
  warehouses,
} from "@/db/schema";
import { buildPositionCode } from "./position-code";

type Db = typeof Database;

/**
 * Acrescentar um corredor ao galpão, pela tela.
 *
 * O corredor novo nasce igual aos que já existem — mesmos andares, mesmas
 * posições por andar. Não há o que escolher, e é essa a regra: o galpão é feito
 * de estantes iguais, e deixar a tela mudar a medida só abriria caminho para
 * um corredor torto que ninguém consegue endireitar depois.
 *
 * Como nada vem preenchido pela tela, também não há medida que alguém possa
 * forjar: o servidor lê o formato do próprio galpão e usa esse.
 *
 * Acrescentar e remover são dois poderes diferentes, e de propósito. Quando a
 * empresa monta uma estante nova, quem está no galpão precisa cadastrá-la hoje,
 * não na semana que vem; já desfazer é outro assunto — uma posição pode ter
 * medicamento guardado, e seu código já está impresso em etiqueta e gravado em
 * movimentação antiga. Por isso aqui só se cria: não existe remoção por tela
 * nenhuma, de ninguém. Tirar corredor é trabalho de banco, com a T.I.
 *
 * O banco defende isso sozinho, e não só esta camada: corredor, andar e posição
 * são `onDelete: "restrict"` em schema.ts, então nem um DELETE solto apaga
 * prateleira que tenha andar, nem andar que tenha posição.
 */

/**
 * Teto de corredores que a tela monta. Não é limite do negócio — é a trava
 * contra o clique repetido sem querer. Passando daí, fala-se com a T.I.
 */
export const LIMITES_DO_CORREDOR = { corredores: 20 } as const;

/**
 * O formato do galpão quando ainda não há corredor nenhum para copiar: o mesmo
 * de `warehouse-layout.ts`, que é por onde um banco novo começa.
 */
export const PADRAO_DO_CORREDOR = { andares: 3, posicoes: 8 } as const;

export interface FormatoDoCorredor {
  andares: number;
  posicoes: number;
}

export interface CorredorAcrescentado extends FormatoDoCorredor {
  numero: number;
  /** Quantas posições foram criadas ao todo (andares × posições). */
  criadas: number;
}

/** Recusa que a pessoa consegue entender e resolver sozinha. */
export class EstruturaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EstruturaError";
  }
}

/**
 * Número do corredor que vem a seguir: o maior que existe, mais um.
 *
 * Buraco na sequência não se reaproveita. Se a T.I. tirou o corredor 3 do
 * banco, o código C3-A1-P01 continua impresso em etiqueta e gravado em
 * movimentação antiga — um corredor 3 novo faria o endereço velho apontar para
 * a prateleira errada.
 */
export function proximoNumero(usados: readonly number[]): number {
  return usados.reduce((maior, numero) => Math.max(maior, numero), 0) + 1;
}

/**
 * O formato que o corredor novo vai ter: o do último corredor do galpão.
 *
 * O último, e não uma média ou o mais comum, porque é dele que o novo fica ao
 * lado na prateleira e no mapa. Galpão vazio cai no padrão de fábrica.
 */
export function formatoACopiar(
  existentes: readonly FormatoDoCorredor[],
): FormatoDoCorredor {
  const ultimo = existentes.at(-1);
  if (!ultimo || ultimo.andares < 1 || ultimo.posicoes < 1) {
    return { ...PADRAO_DO_CORREDOR };
  }
  return { andares: ultimo.andares, posicoes: ultimo.posicoes };
}

/**
 * Lê do banco o formato das estantes de um estoque, na ordem dos corredores.
 * As posições de um corredor são contadas no seu último andar, que é o que
 * `formatoACopiar` usa para espelhar a estante vizinha.
 */
export async function formatosDoEstoque(
  database: Db,
  warehouseId: string,
): Promise<{ numero: number; andares: number; posicoes: number }[]> {
  const linhas = await database
    .select({
      numero: corridors.number,
      andar: levels.number,
      posicao: positions.number,
    })
    .from(corridors)
    .innerJoin(levels, eq(levels.corridorId, corridors.id))
    .innerJoin(positions, eq(positions.levelId, levels.id))
    .where(eq(corridors.warehouseId, warehouseId))
    .orderBy(asc(corridors.number), asc(levels.number), asc(positions.number));

  const porCorredor = new Map<number, Map<number, number>>();
  for (const linha of linhas) {
    const andares = porCorredor.get(linha.numero) ?? new Map<number, number>();
    andares.set(linha.andar, (andares.get(linha.andar) ?? 0) + 1);
    porCorredor.set(linha.numero, andares);
  }

  return [...porCorredor.entries()]
    .sort(([a], [b]) => a - b)
    .map(([numero, andares]) => ({
      numero,
      andares: andares.size,
      posicoes: [...andares.values()].at(-1) ?? 0,
    }));
}

/**
 * Cria no banco o corredor seguinte, igual ao último do galpão.
 *
 * Não reaproveita `provisionWarehouse` (o do `npm run db:seed`) por um motivo:
 * lá tudo é `onConflictDoNothing`, o que é certo para um provisionamento que
 * roda de novo sobre o galpão inteiro, e errado aqui. Duas pessoas clicando no
 * mesmo instante calculariam o mesmo número, e a segunda, calada, penduraria
 * os andares dela no corredor da primeira. Aqui o conflito é detectado e
 * contado para a pessoa.
 */
export async function acrescentarCorredor(
  database: Db,
  warehouseId: string,
  userId: string,
): Promise<CorredorAcrescentado> {
  return database.transaction(async (tx) => {
    const warehouse = await tx.query.warehouses.findFirst({
      where: eq(warehouses.id, warehouseId),
    });
    if (!warehouse) throw new EstruturaError("Este estoque não existe mais. Atualize a página.");

    const existentes = await formatosDoEstoque(tx as unknown as Db, warehouse.id);

    if (existentes.length >= LIMITES_DO_CORREDOR.corredores) {
      throw new EstruturaError(
        `Este estoque já tem ${existentes.length} corredores, o máximo que se monta pela tela. Para ir além, fale com a T.I.`,
      );
    }

    const numero = proximoNumero(existentes.map((corredor) => corredor.numero));
    const formato = formatoACopiar(existentes);

    const [corredor] = await tx
      .insert(corridors)
      .values({ warehouseId: warehouse.id, number: numero })
      .onConflictDoNothing()
      .returning({ id: corridors.id });

    /*
     * Nada voltou: entre a contagem e esta linha alguém criou o corredor
     * `numero`. Pendurar os andares no corredor de outra pessoa seria pior do
     * que recusar — e como daqui não sai remoção, não haveria como desfazer.
     */
    if (!corredor) {
      throw new EstruturaError(
        `O corredor ${numero} acabou de ser criado por outra pessoa. Atualize o mapa e confira antes de acrescentar outro.`,
      );
    }

    // Sem `onConflictDoNothing` daqui para baixo: o corredor nasceu agora, então
    // não há o que conflitar. Se houvesse, seria defeito de verdade, e defeito
    // tem de aparecer — não ser engolido como linha que não foi criada.
    let criadas = 0;
    for (let andar = 1; andar <= formato.andares; andar++) {
      const [nivel] = await tx
        .insert(levels)
        .values({ corridorId: corredor.id, number: andar })
        .returning({ id: levels.id });

      const linhas = Array.from({ length: formato.posicoes }, (_, i) => ({
        levelId: nivel.id,
        number: i + 1,
        code: buildPositionCode(
          { corridor: numero, level: andar, position: i + 1 },
          warehouse.codePrefix,
        ),
      }));

      criadas += (await tx.insert(positions).values(linhas).returning({ id: positions.id })).length;
    }

    /*
     * O registro entra na mesma transação que cria o corredor: ou as duas
     * coisas acontecem, ou nenhuma. Corredor que nasce sem dono registrado é
     * exatamente o que não pode escapar.
     */
    await tx.insert(structureEvents).values({
      type: "CORRIDOR_ADDED",
      warehouseId: warehouse.id,
      corridorNumber: numero,
      levelCount: formato.andares,
      positionCount: criadas,
      firstCode: buildPositionCode(
        { corridor: numero, level: 1, position: 1 },
        warehouse.codePrefix,
      ),
      lastCode: buildPositionCode(
        { corridor: numero, level: formato.andares, position: formato.posicoes },
        warehouse.codePrefix,
      ),
      userId,
    });

    return { numero, andares: formato.andares, posicoes: formato.posicoes, criadas };
  });
}

/* ── Remover um corredor ─────────────────────────────────────────────────── */

/**
 * Por que a remoção é tão estreita.
 *
 * Posição que um dia guardou medicamento está presa a duas coisas: a linha de
 * estoque e o histórico de movimentação, ambos `onDelete: "restrict"` em
 * schema.ts. O banco recusa apagá-la, e isso é proteção, não estorvo — o
 * código dela já saiu impresso em etiqueta e já foi gravado em movimentação
 * antiga, e apagar a posição deixaria o histórico apontando para o nada.
 *
 * Então "vazio agora" não basta: um corredor que esvaziou ontem continua preso
 * ao que passou por ele. O que se remove é só o corredor que nunca foi usado —
 * tipicamente um acrescentado por engano, ou cuja estante acabou não sendo
 * montada. Esta função diz isso antes de tentar, para a pessoa ler um motivo
 * em vez de um erro do banco.
 */
export async function motivoParaNaoRemover(
  database: Db,
  warehouseId: string,
  corridorNumber: number,
): Promise<string | null> {
  const corredor = await database.query.corridors.findFirst({
    where: and(eq(corridors.warehouseId, warehouseId), eq(corridors.number, corridorNumber)),
  });
  if (!corredor) return "Este corredor não existe mais. Atualize o mapa.";

  const [quantos] = await database
    .select({ total: count() })
    .from(corridors)
    .where(eq(corridors.warehouseId, warehouseId));
  if ((quantos?.total ?? 0) <= 1) {
    return "É o único corredor do estoque. Removê-lo deixaria o galpão sem mapa nenhum.";
  }

  const doCorredor = database
    .select({ id: positions.id })
    .from(positions)
    .innerJoin(levels, eq(levels.id, positions.levelId))
    .where(eq(levels.corridorId, corredor.id));

  const [guardados] = await database
    .select({ total: count() })
    .from(stockItems)
    .where(inArray(stockItems.positionId, doCorredor));
  if ((guardados?.total ?? 0) > 0) {
    return "Este corredor já guardou medicamento. As posições dele estão presas ao histórico e não podem ser apagadas.";
  }

  const [movimentados] = await database
    .select({ total: count() })
    .from(stockMovements)
    .where(
      or(
        inArray(stockMovements.fromPositionId, doCorredor),
        inArray(stockMovements.toPositionId, doCorredor),
      ),
    );
  if ((movimentados?.total ?? 0) > 0) {
    return "Já houve movimentação nas posições deste corredor. O histórico aponta para elas e não pode ficar órfão.";
  }

  return null;
}

export interface CorredorRemovido {
  numero: number;
  posicoes: number;
}

/**
 * Apaga um corredor que nunca foi usado, com seus andares e posições.
 *
 * Confere o motivo dentro da mesma transação em que apaga: conferir fora dela
 * deixaria uma fresta entre a resposta e a execução, e nessa fresta cabe uma
 * entrada de estoque na posição que está prestes a sumir.
 */
export async function removerCorredor(
  database: Db,
  warehouseId: string,
  corridorNumber: number,
  userId: string,
): Promise<CorredorRemovido> {
  return database.transaction(async (tx) => {
    const impedimento = await motivoParaNaoRemover(
      tx as unknown as Db,
      warehouseId,
      corridorNumber,
    );
    if (impedimento) throw new EstruturaError(impedimento);

    const corredor = (await tx.query.corridors.findFirst({
      where: and(eq(corridors.warehouseId, warehouseId), eq(corridors.number, corridorNumber)),
    }))!;

    const andares = await tx
      .select({ id: levels.id })
      .from(levels)
      .where(eq(levels.corridorId, corredor.id));
    const idsDosAndares = andares.map((andar) => andar.id);

    /*
     * Os endereços são lidos ANTES de apagar: depois não há de onde tirá-los,
     * e é por eles que o registro fica legível para quem ler daqui a um ano.
     */
    const codigos = await tx
      .select({ code: positions.code })
      .from(positions)
      .innerJoin(levels, eq(levels.id, positions.levelId))
      .where(eq(levels.corridorId, corredor.id))
      .orderBy(asc(levels.number), asc(positions.number));

    let apagadas = 0;
    if (idsDosAndares.length > 0) {
      apagadas = (
        await tx
          .delete(positions)
          .where(inArray(positions.levelId, idsDosAndares))
          .returning({ id: positions.id })
      ).length;
      await tx.delete(levels).where(eq(levels.corridorId, corredor.id));
    }
    await tx.delete(corridors).where(eq(corridors.id, corredor.id));

    await tx.insert(structureEvents).values({
      type: "CORRIDOR_REMOVED",
      warehouseId,
      corridorNumber,
      levelCount: idsDosAndares.length,
      positionCount: apagadas,
      firstCode: codigos[0]?.code ?? "",
      lastCode: codigos.at(-1)?.code ?? "",
      userId,
    });

    return { numero: corridorNumber, posicoes: apagadas };
  });
}
