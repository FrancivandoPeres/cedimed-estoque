import * as z from "zod";

/**
 * O nome do cadastro: quem responde pela conta.
 *
 * É o par do apelido de `display-name.ts`, e os dois existem separados de
 * propósito. Este é o nome da pessoa; aquele é como ela pede para ser
 * chamada. Num distribuidor de medicamento o rastro precisa apontar para uma
 * pessoa, e num campo só a troca de apelido apagaria o nome de quem assinou
 * cada movimentação.
 *
 * Duas telas escrevem aqui, e por isso a regra mora neste arquivo e não
 * dentro de uma delas: a pessoa, em Meu perfil, e a T.I., quando corrige o
 * cadastro de alguém. Regra duplicada é regra que um dia diverge, e aí a
 * mesma digitação passa num caminho e é recusada no outro.
 */

/** Cabe num nome completo brasileiro sem apertar. */
export const ACCOUNT_NAME_MAX_LENGTH = 80;

const temLetra = /\p{L}/u;

/** Só o nome em si. Quem precisa de motivo junto compõe por cima. */
export const AccountNameValue = z
  .string({ error: "Escreva o nome de quem responde pela conta." })
  .trim()
  .min(1, { error: "Escreva o nome de quem responde pela conta." })
  .max(ACCOUNT_NAME_MAX_LENGTH, { error: `Use no máximo ${ACCOUNT_NAME_MAX_LENGTH} caracteres.` })
  .refine((valor) => temLetra.test(valor), { error: "Use letras — é o nome de uma pessoa." })
  .transform((valor) => valor.replace(/\s+/g, " "));
