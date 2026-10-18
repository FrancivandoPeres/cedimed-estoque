import * as z from "zod";

/**
 * O nome de tratamento: como a pessoa pede para ser chamada no sistema.
 *
 * É separado do `name` da conta de propósito. O `name` é o nome de quem
 * responde pelo acesso — quem a T.I. cadastrou, o que fica na matriz de
 * acessos. O nome de tratamento é como o galpão chama essa pessoa, e quem
 * escolhe é ela. Juntar os dois num campo só faria a troca de apelido apagar
 * o nome de quem assinou cada movimentação.
 *
 * Por isso ele vale só onde a pessoa fala consigo mesma: o rodapé do menu e
 * a saudação de entrada. **Nas telas de rastreio — Movimentações, o filtro
 * por usuário, Lotes retidos e Liberações — vale o `name` da conta**, que
 * nenhuma tela altera. Se o apelido valesse ali, bastaria alguém se chamar
 * "Francivando" para o histórico dizer que foi o Francivando quem tirou o
 * remédio. Num distribuidor de medicamento, o rastro tem que apontar para
 * uma pessoa, não para um apelido que ela mesma escolheu hoje.
 */

/** Cabe na faixa de 272px do menu sem cortar no meio da palavra. */
export const DISPLAY_NAME_MAX_LENGTH = 24;
const DISPLAY_NAME_MIN_LENGTH = 2;

/** Nome como será exibido: sem espaços sobrando; vazio volta ao nome da conta. */
export function cleanDisplayName(value: string): string | null {
  const clean = value.trim().replace(/\s+/g, " ").slice(0, DISPLAY_NAME_MAX_LENGTH);
  return clean || null;
}

/** O nome que o resto da equipe vê. */
export function treatmentName(user: { name: string; displayName: string | null }): string {
  return user.displayName ?? user.name;
}

const temLetra = /\p{L}/u;

export const DisplayNameSchema = z.object({
  displayName: z
    .string({ error: "Escreva como quer ser chamado." })
    .trim()
    // O limite é recusado, não cortado escondido: quem digitou demais precisa
    // saber que o sistema não vai guardar o que ele escreveu.
    .max(DISPLAY_NAME_MAX_LENGTH, {
      error: `Use no máximo ${DISPLAY_NAME_MAX_LENGTH} caracteres.`,
    })
    .refine((value) => value === "" || value.replace(/\s+/g, " ").length >= DISPLAY_NAME_MIN_LENGTH, {
      error: "Escreva pelo menos duas letras.",
    })
    .refine((value) => value === "" || temLetra.test(value), {
      error: "Use letras — é o nome que a equipe vai ler.",
    })
    .transform(cleanDisplayName),
});
