import { and, ne, sql } from "drizzle-orm";
import type { db as Database } from "@/db/client";
import { users } from "@/db/schema";

type Db = typeof Database;
/** O mesmo banco visto de dentro de uma transação. */
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Dois cadastros não podem ter o mesmo nome.
 *
 * Não é capricho de cadastro: é o que sustenta as telas de aprovação. Em
 * Liberações, em Lotes retidos e no painel do mapa, o pedido aparece como
 * "Pedido por Francivando" — só o nome, sem e-mail ao lado. Quem aprova
 * decide por aquele nome.
 *
 * Enquanto só a T.I. escrevia nomes, nome avulso bastava. Desde que a própria
 * pessoa passou a escrever o seu, bastaria alguém se registrar com o nome de
 * um colega para o pedido de liberação parecer de outra pessoa. Num
 * distribuidor de medicamento, quem liberou um lote retido não pode ser
 * ambíguo.
 *
 * A comparação ignora caixa e espaço sobrando, senão "ana souza" passaria ao
 * lado de "Ana Souza" e o problema voltaria escrito de outro jeito. A conta
 * desativada continua contando: o histórico dela não desaparece do sistema, e
 * herdar o nome de quem saiu confundiria o rastro do mesmo jeito.
 *
 * Roda dentro da transação que vai gravar, de propósito. Conferir antes e
 * gravar depois deixaria a fresta em que duas pessoas escolhem o mesmo nome
 * ao mesmo tempo e as duas passam.
 */
export class NomeEmUsoError extends Error {
  constructor() {
    super(
      "Já existe uma conta com esse nome. Acrescente um sobrenome para diferenciar — " +
        "é por ele que a equipe vê quem pediu a liberação de um lote.",
    );
    this.name = "NomeEmUsoError";
  }
}

export async function assertNomeLivre(
  tx: Db | Tx,
  nome: string,
  exceto: string,
): Promise<void> {
  const [conflito] = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        ne(users.id, exceto),
        sql`lower(btrim(${users.name})) = lower(btrim(${nome}))`,
      ),
    )
    .limit(1);

  if (conflito) throw new NomeEmUsoError();
}
