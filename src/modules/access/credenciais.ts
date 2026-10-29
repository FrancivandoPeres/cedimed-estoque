import { randomInt } from "node:crypto";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import * as z from "zod";
import type { db as Database } from "@/db/client";
import { accessAuditLog, userNotices, users } from "@/db/schema";
import { hashPassword } from "@/modules/auth/password";
import { AccessRuleError, assertCanManageUser, type Actor, REASON_MAX, REASON_MIN } from "./rules";
import { comecoDaSenha, SORTEIO_NA_SENHA } from "./senha-padrao";

type Db = typeof Database;
/** O mesmo banco visto de dentro de uma transação. */
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * As credenciais de entrada: o e-mail com que cada pessoa entra e a senha.
 *
 * **A senha não pode ser lida por ninguém, nem pela T.I.** O banco guarda só a
 * marca irreversível dela (bcrypt); quando alguém entra, o sistema refaz a
 * marca e compara. Esta tela não mostra senha porque não existe senha para
 * mostrar.
 *
 * **Isso protege menos do que parece desde que a senha passou a seguir o
 * padrão da casa.** A marca é irreversível, mas só é irreversível na prática
 * quando não dá para adivinhar o que entrou nela. Com o formato conhecido, a
 * busca cai para o sorteio do fim — 175.616 tentativas, que uma placa de
 * vídeo comum refaz em segundos. Quem levar o banco, ou um arquivo de cópia,
 * sai com as senhas. Ver `senha-padrao.ts`.
 *
 * O que a T.I. pode é **definir uma senha nova** para quem perdeu a sua. A
 * senha nova aparece uma vez, na resposta desta função, para ser entregue à
 * pessoa. Daí em diante ela também some: não é gravada em lugar nenhum além
 * da marca.
 */

// ─── A senha que o sistema sorteia ─────────────────────────────────────────

/**
 * Sem `0 O o 1 l I`, que se confundem em qualquer fonte.
 *
 * A senha vai ser lida em voz alta, copiada num papel ou digitada do outro
 * lado do balcão. Um zero que vira letra custa uma segunda ida até a T.I.
 */
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

/** Doze caracteres sorteados dão folga de sobra contra tentativa e erro. */
export const TAMANHO_DA_SENHA_GERADA = 12;

/**
 * Sorteia uma senha.
 *
 * `randomInt` do Node é o sorteio criptográfico, sem viés. `Math.random` não
 * serve: é previsível, e previsível numa senha é o mesmo que escrita na porta.
 */
export function gerarSenha(tamanho = TAMANHO_DA_SENHA_GERADA): string {
  let senha = "";
  for (let i = 0; i < tamanho; i += 1) senha += ALFABETO[randomInt(ALFABETO.length)];
  return senha;
}


// ─── O que a tela aceita ───────────────────────────────────────────────────

export const SENHA_MIN = 10;
export const SENHA_MAX = 72;

/**
 * A senha no padrão da casa: `Bruno2026#K7X`.
 *
 * O começo é o nome da pessoa e o ano, que se dita sem soletrar; o fim é
 * sorteado, que é o que impede alguém de deduzir a senha do colega olhando a
 * tela. Ver `senha-padrao.ts` para o porquê da forma.
 *
 * Nome curto não produz senha curta: o sorteio cresce até alcançar o mínimo,
 * em vez de entregar algo mais fraco do que a tela exige de quem digita.
 */
export function gerarSenhaDaCasa(nome: string, hoje = new Date()): string {
  const comeco = comecoDaSenha(nome, hoje);
  const faltam = Math.max(0, SENHA_MIN - comeco.length - SORTEIO_NA_SENHA);
  return comeco + gerarSenha(SORTEIO_NA_SENHA + faltam);
}

const motivo = z
  .string({ error: "Escreva o motivo." })
  .trim()
  .min(REASON_MIN, { error: `Explique o motivo em pelo menos ${REASON_MIN} caracteres.` })
  .max(REASON_MAX, { error: `Use no máximo ${REASON_MAX} caracteres.` });

/** A própria senha de quem está mexendo, para confirmar a mudança. */
const confirmacao = z
  .string({ error: "Digite a sua senha para confirmar." })
  .min(1, { error: "Digite a sua senha para confirmar." });

export const TrocaDeEmailSchema = z.object({
  email: z
    .string({ error: "Escreva o e-mail novo." })
    .trim()
    .toLowerCase()
    .min(1, { error: "Escreva o e-mail novo." })
    .max(160, { error: "Use no máximo 160 caracteres." })
    .pipe(z.email({ error: "Esse e-mail não parece válido." })),
  reason: motivo,
  confirmation: confirmacao,
});

export const NovaSenhaSchema = z.object({
  /**
   * Vazio quando a T.I. deixou o sistema sortear. Não é "opcional" por
   * descuido: é a diferença entre escolher e deixar sortear, e o formulário
   * precisa das duas.
   */
  senha: z
    .string()
    .trim()
    .max(SENHA_MAX, { error: `Use no máximo ${SENHA_MAX} caracteres.` })
    .refine((valor) => valor === "" || valor.length >= SENHA_MIN, {
      error: `A senha precisa de pelo menos ${SENHA_MIN} caracteres.`,
    }),
  reason: motivo,
  confirmation: confirmacao,
});

// ─── Erros que a tela sabe explicar ────────────────────────────────────────

export class EmailEmUsoError extends Error {
  constructor(readonly email: string) {
    super(`Já existe uma conta com o e-mail ${email}. Dois logins iguais o sistema não aceita.`);
    this.name = "EmailEmUsoError";
  }
}

export class ContaNaoEncontradaError extends Error {
  constructor() {
    super("Essa conta não existe mais. Atualize a página.");
    this.name = "ContaNaoEncontradaError";
  }
}

// ─── A lista ───────────────────────────────────────────────────────────────

export interface LoginDeUsuario {
  id: string;
  name: string;
  displayName: string | null;
  email: string;
  role: (typeof users.$inferSelect)["role"];
  active: boolean;
  lastLoginAt: Date | null;
  /**
   * Quando a T.I. definiu a senha desta conta pela última vez; nulo quando
   * nunca definiu.
   *
   * Vem do livro-razão, não de uma coluna: é lá que a troca fica registrada,
   * e uma segunda cópia da mesma data só teria como novidade a chance de
   * discordar da primeira.
   */
  senhaDefinidaEm: Date | null;
}

export async function listarLogins(database: Db): Promise<LoginDeUsuario[]> {
  const ultimaTroca = database
    .select({
      targetUserId: accessAuditLog.targetUserId,
      em: sql<Date>`max(${accessAuditLog.createdAt})`.as("em"),
    })
    .from(accessAuditLog)
    .where(eq(accessAuditLog.action, "PASSWORD_RESET"))
    .groupBy(accessAuditLog.targetUserId)
    .as("ultima_troca");

  const linhas = await database
    .select({
      id: users.id,
      name: users.name,
      displayName: users.displayName,
      email: users.email,
      role: users.role,
      active: users.active,
      lastLoginAt: users.lastLoginAt,
      senhaDefinidaEm: ultimaTroca.em,
    })
    .from(users)
    .leftJoin(ultimaTroca, eq(ultimaTroca.targetUserId, users.id))
    .orderBy(users.name);

  return linhas.map((linha) => ({
    ...linha,
    // O driver devolve a agregação como texto; a tela espera data.
    senhaDefinidaEm: linha.senhaDefinidaEm ? new Date(linha.senhaDefinidaEm) : null,
  }));
}

// ─── As duas mudanças ──────────────────────────────────────────────────────

async function alvoDe(tx: Tx, targetUserId: string) {
  const [alvo] = await tx
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
    })
    .from(users)
    .where(eq(users.id, targetUserId));
  if (!alvo) throw new ContaNaoEncontradaError();
  return alvo;
}

export interface TrocaDeEmailResult {
  nome: string;
  emailAnterior: string;
  emailNovo: string;
}

/**
 * Troca o e-mail com que uma pessoa entra.
 *
 * Tudo numa transação: o e-mail muda, o livro-razão recebe a linha e a pessoa
 * recebe o recado. Separados, daria para trocar a porta de entrada de alguém
 * sem ela saber — e ela descobriria na manhã seguinte, do lado de fora.
 *
 * A senha não é tocada: quem troca de e-mail continua entrando com a senha
 * que já tinha.
 */
export async function trocarEmail(
  database: Db,
  actor: Actor,
  targetUserId: string,
  input: { email: string; reason: string },
): Promise<TrocaDeEmailResult> {
  return database.transaction(async (tx) => {
    const alvo = await alvoDe(tx, targetUserId);
    assertCanManageUser(actor, alvo);

    if (alvo.email === input.email) {
      throw new AccessRuleError("NOTHING_TO_CHANGE", "Esse já é o e-mail desta conta.");
    }

    const [ocupado] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, input.email), ne(users.id, targetUserId)))
      .limit(1);
    if (ocupado) throw new EmailEmUsoError(input.email);

    await tx.update(users).set({ email: input.email }).where(eq(users.id, targetUserId));

    await tx.insert(accessAuditLog).values({
      actorId: actor.id,
      targetUserId,
      action: "EMAIL_CHANGED",
      permission: null,
      previousValue: alvo.email,
      newValue: input.email,
      reason: input.reason,
    });

    // O recado cita o e-mail novo: sem ele, "seu e-mail mudou" não diz para qual.
    await tx.insert(userNotices).values({
      userId: targetUserId,
      type: "EMAIL_CHANGED_BY_TI",
      detail: input.email,
    });

    return { nome: alvo.name, emailAnterior: alvo.email, emailNovo: input.email };
  });
}

export interface NovaSenhaResult {
  nome: string;
  /** A senha em texto, para ser entregue. Não volta a existir depois disto. */
  senha: string;
  /** Verdadeiro quando o sistema sorteou em vez de a T.I. escolher. */
  gerada: boolean;
}

/**
 * Define uma senha nova para alguém que perdeu a sua.
 *
 * Quatro coisas na mesma transação: a marca da senha nova, o corte das
 * sessões, a linha do livro-razão e o recado. O corte é o que separa trocar a
 * senha de tirar o acesso — sem ele, a aba que a pessoa deixou aberta
 * continuaria trabalhando até vencer sozinha, e trocar a senha de quem saiu
 * da empresa não adiantaria nada hoje.
 *
 * A senha em texto sai daqui pela resposta e não é gravada em lugar nenhum,
 * nem no registro. Quem a recebe tem uma chance de anotar.
 */
export async function definirSenha(
  database: Db,
  actor: Actor,
  targetUserId: string,
  input: { senha?: string; reason: string },
): Promise<NovaSenhaResult> {
  const escolhida = input.senha?.trim();
  const gerada = !escolhida;

  /*
    A senha da casa começa pelo nome, então ele precisa ser lido antes de ela
    existir — e a marca, antes da transação, porque o bcrypt é lento de
    propósito e segurar a transação durante ele travaria a tabela à toa.

    Ler o nome aqui não decide nada: quem pode mexer em quem continua sendo
    decidido lá dentro, por `assertCanManageUser`. Se a conta não existir, a
    transação recusa e esta senha é descartada sem nunca ter sido gravada.
  */
  const senha = escolhida || gerarSenhaDaCasa(await nomeDe(database, targetUserId));
  const marca = await hashPassword(senha);

  return database.transaction(async (tx) => {
    const alvo = await alvoDe(tx, targetUserId);
    assertCanManageUser(actor, alvo);

    await tx
      .update(users)
      .set({ passwordHash: marca, sessionsValidFrom: new Date() })
      .where(eq(users.id, targetUserId));

    await tx.insert(accessAuditLog).values({
      actorId: actor.id,
      targetUserId,
      action: "PASSWORD_RESET",
      permission: null,
      // Nunca a senha, nem a antiga nem a nova: só de onde ela veio.
      previousValue: null,
      newValue: gerada ? "sorteada pelo sistema" : "escolhida pela T.I.",
      reason: input.reason,
    });

    await tx.insert(userNotices).values({
      userId: targetUserId,
      type: "PASSWORD_RESET_BY_TI",
      detail: null,
    });

    return { nome: alvo.name, senha, gerada };
  });
}

/**
 * O nome de uma conta, só para montar a senha. Vazio quando não existe — a
 * transação é que recusa a conta inexistente, com o erro que a tela explica.
 */
async function nomeDe(database: Db, userId: string): Promise<string> {
  const [linha] = await database
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, userId));
  return linha?.name ?? "";
}

/** A última troca de senha registrada para alguém — usada pelos testes e pela tela. */
export async function ultimaTrocaDeSenha(database: Db, userId: string): Promise<Date | null> {
  const [linha] = await database
    .select({ em: accessAuditLog.createdAt })
    .from(accessAuditLog)
    .where(and(eq(accessAuditLog.targetUserId, userId), eq(accessAuditLog.action, "PASSWORD_RESET")))
    .orderBy(desc(accessAuditLog.createdAt))
    .limit(1);
  return linha?.em ?? null;
}
