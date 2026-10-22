import { and, asc, eq, gt, inArray, or, sql } from "drizzle-orm";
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
/**
 * Dos corredores pedidos, quais já guardaram medicamento ou tiveram
 * movimentação — ou seja, quais têm endereço que já circulou fora do sistema.
 */
async function corredoresUsados(database: Db, corridorIds: string[]): Promise<Set<string>> {
  if (corridorIds.length === 0) return new Set();

  const comEstoque = await database
    .select({ corridorId: levels.corridorId })
    .from(stockItems)
    .innerJoin(positions, eq(positions.id, stockItems.positionId))
    .innerJoin(levels, eq(levels.id, positions.levelId))
    .where(inArray(levels.corridorId, corridorIds))
    .groupBy(levels.corridorId);

  const comMovimento = await database
    .select({ corridorId: levels.corridorId })
    .from(stockMovements)
    .innerJoin(
      positions,
      or(
        eq(positions.id, stockMovements.fromPositionId),
        eq(positions.id, stockMovements.toPositionId),
      ),
    )
    .innerJoin(levels, eq(levels.id, positions.levelId))
    .where(inArray(levels.corridorId, corridorIds))
    .groupBy(levels.corridorId);

  return new Set([...comEstoque, ...comMovimento].map((linha) => linha.corridorId));
}

export async function motivoParaNaoRemover(
  database: Db,
  warehouseId: string,
  corridorNumber: number,
): Promise<string | null> {
  const doEstoque = await database
    .select({ id: corridors.id, number: corridors.number })
    .from(corridors)
    .where(eq(corridors.warehouseId, warehouseId))
    .orderBy(asc(corridors.number));

  const corredor = doEstoque.find((c) => c.number === corridorNumber);
  if (!corredor) return "Este corredor não existe mais. Atualize o mapa.";

  if (doEstoque.length <= 1) {
    return "É o único corredor do estoque. Removê-lo deixaria o galpão sem mapa nenhum.";
  }

  /*
   * Os de cima entram na conta junto com o que sai, porque eles vão descer de
   * número para a sequência não ficar com buraco — e descer de número troca o
   * endereço das posições. Um corredor que já guardou medicamento tem etiqueta
   * impressa na prateleira dizendo C6; renumerá-lo para C5 faria a etiqueta
   * mentir, e quem fosse buscar iria à estante errada.
   */
  const acima = doEstoque.filter((c) => c.number > corridorNumber);
  const usados = await corredoresUsados(database, [corredor.id, ...acima.map((c) => c.id)]);

  if (usados.has(corredor.id)) {
    return "Este corredor já guardou medicamento ou teve movimentação. As posições dele estão presas ao histórico e não podem ser apagadas.";
  }

  const impedidos = acima.filter((c) => usados.has(c.id)).map((c) => c.number);
  if (impedidos.length > 0) {
    const lista = impedidos.join(", ");
    return `Para não deixar buraco na numeração, os corredores acima descem um número ao remover este — e ${
      impedidos.length === 1 ? `o corredor ${lista} já foi usado` : `os corredores ${lista} já foram usados`
    }. Mudar o número deles faria a etiqueta da prateleira discordar do sistema.`;
  }

  return null;
}

export interface CorredorRemovido {
  numero: number;
  posicoes: number;
  /** Corredores que desceram de número para fechar o buraco: 6 → 5, 7 → 6… */
  renumerados: { de: number; para: number }[];
}

/**
 * Reescreve o número de um corredor e o endereço de todas as posições dele.
 *
 * Só é chamada para corredor que nunca foi usado — `motivoParaNaoRemover`
 * garante isso antes. Sem essa garantia, isto seria reescrever endereço que já
 * está impresso em etiqueta e gravado em movimentação antiga.
 *
 * O código é refeito por `buildPositionCode`, e não por substituição de texto
 * no código antigo: a forma do endereço tem um dono só no sistema, e trocar
 * "C6" por "C5" na marra criaria um segundo.
 */
async function renumerarCorredor(
  tx: Db,
  corridorId: string,
  novoNumero: number,
  prefixo: string | null,
): Promise<void> {
  const vagas = await tx
    .select({ id: positions.id, andar: levels.number, posicao: positions.number })
    .from(positions)
    .innerJoin(levels, eq(levels.id, positions.levelId))
    .where(eq(levels.corridorId, corridorId));

  for (const vaga of vagas) {
    await tx
      .update(positions)
      .set({
        code: buildPositionCode(
          { corridor: novoNumero, level: vaga.andar, position: vaga.posicao },
          prefixo,
        ),
      })
      .where(eq(positions.id, vaga.id));
  }

  await tx.update(corridors).set({ number: novoNumero }).where(eq(corridors.id, corridorId));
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
    /*
     * Tranca as posições deste corredor e dos de cima ANTES de conferir se
     * foram usados. Sem isso há uma fresta entre a conferência e a escrita, e
     * nela cabe uma entrada de estoque: a conferência diria "corredor 5 está
     * limpo", a entrada chegaria, e a renumeração trocaria o endereço debaixo
     * do remédio que acabou de ser guardado — o estrago que esta trava inteira
     * existe para impedir.
     *
     * A remoção em si não precisaria disto: é um DELETE, e a chave estrangeira
     * `restrict` o barraria de qualquer jeito. A renumeração é um UPDATE, e
     * UPDATE não esbarra em chave nenhuma — ficaria sem rede.
     *
     * `for update` conflita com o `for key share` que o Postgres tira ao
     * conferir a chave estrangeira de um stock_item novo, então a entrada
     * concorrente espera esta transação terminar. A ordem fixa por id evita
     * que duas remoções simultâneas travem uma na outra.
     */
    await tx.execute(sql`
      select p.id
      from positions p
      join levels l on l.id = p.level_id
      join corridors c on c.id = l.corridor_id
      where c.warehouse_id = ${warehouseId} and c.number >= ${corridorNumber}
      order by p.id
      for update of p, c
    `);

    const impedimento = await motivoParaNaoRemover(
      tx as unknown as Db,
      warehouseId,
      corridorNumber,
    );
    if (impedimento) throw new EstruturaError(impedimento);

    const warehouse = (await tx.query.warehouses.findFirst({
      where: eq(warehouses.id, warehouseId),
    }))!;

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

    /*
     * Fecha o buraco: cada corredor acima desce um número.
     *
     * Em ordem crescente, e isso não é detalhe — o número e o código da
     * posição são únicos no banco. Descendo o 6 para 5 primeiro (o 5 acabou de
     * sair, então está livre), depois o 7 para 6, nunca há dois corredores
     * disputando o mesmo número. Na ordem inversa, o primeiro esbarraria em si
     * mesmo.
     *
     * Só chega aqui corredor nunca usado: `motivoParaNaoRemover` barra antes
     * se algum dos de cima tiver histórico.
     */
    const acima = await tx
      .select({ id: corridors.id, number: corridors.number })
      .from(corridors)
      .where(and(eq(corridors.warehouseId, warehouseId), gt(corridors.number, corridorNumber)))
      .orderBy(asc(corridors.number));

    const renumerados: { de: number; para: number }[] = [];
    for (const vizinho of acima) {
      const novo = vizinho.number - 1;
      await renumerarCorredor(tx as unknown as Db, vizinho.id, novo, warehouse.codePrefix);
      renumerados.push({ de: vizinho.number, para: novo });

      await tx.insert(structureEvents).values({
        type: "CORRIDOR_RENUMBERED",
        warehouseId,
        corridorNumber: novo,
        previousNumber: vizinho.number,
        levelCount: 0,
        positionCount: 0,
        firstCode: buildPositionCode(
          { corridor: novo, level: 1, position: 1 },
          warehouse.codePrefix,
        ),
        lastCode: "",
        userId,
      });
    }

    return { numero: corridorNumber, posicoes: apagadas, renumerados };
  });
}
