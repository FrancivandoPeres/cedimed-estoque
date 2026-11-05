import { eq } from "drizzle-orm";
import * as z from "zod";
import type { db as Database } from "@/db/client";
import { accessAuditLog, users } from "@/db/schema";
import { SENHA_MAX, SENHA_MIN } from "@/modules/access/credenciais";

/**
 * A própria pessoa troca a própria senha, em Meu perfil.
 *
 * Antes só a T.I. definia senha, e a senha ditada no balcão ficava valendo
 * para sempre: quem a ouviu, quem a leu no papel, quem estava do lado. A
 * troca devolve à pessoa uma senha que só ela sabe.
 *
 * Pede a senha atual, e isso não é cerimônia: o celular destravado esquecido
 * no balcão já está logado, e sem a senha atual qualquer um que o pegasse
 * trocaria a senha do dono e o deixaria para fora da própria conta.
 */

type Db = typeof Database;

export const TrocaDeSenhaSchema = z
  .object({
    atual: z.string({ error: "Digite a sua senha atual." }).min(1, {
      error: "Digite a sua senha atual.",
    }),
    nova: z
      .string({ error: "Digite a senha nova." })
      .min(SENHA_MIN, { error: `A senha nova precisa de pelo menos ${SENHA_MIN} caracteres.` })
      .max(SENHA_MAX, { error: `Use no máximo ${SENHA_MAX} caracteres.` }),
    repetida: z.string({ error: "Repita a senha nova." }),
  })
  .refine((dados) => dados.nova === dados.repetida, {
    path: ["repetida"],
    error: "As duas senhas novas não são iguais. Confira com o olho.",
  })
  .refine((dados) => dados.nova !== dados.atual, {
    path: ["nova"],
    error: "A senha nova precisa ser diferente da atual.",
  });

/**
 * Grava a senha nova, já transformada em marca (bcrypt), e corta as sessões
 * abertas da conta — num celular esquecido, numa aba de outro computador.
 * Trocar a senha e deixar essas sessões vivas seria trocar a fechadura sem
 * recolher a chave. Quem chama abre de novo a sessão deste aparelho.
 *
 * A troca vai para o livro-razão como qualquer outra mudança na conta, mas
 * sem a senha: nem a antiga, nem a nova.
 */
export async function trocarMinhaSenha(
  db: Db,
  userId: string,
  marcaNova: string,
  agora: Date = new Date(),
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash: marcaNova, sessionsValidFrom: agora })
      .where(eq(users.id, userId));

    await tx.insert(accessAuditLog).values({
      actorId: userId,
      targetUserId: userId,
      action: "PASSWORD_CHANGED",
      permission: null,
      previousValue: null,
      newValue: null,
      reason: "A própria pessoa trocou a senha, em Meu perfil.",
    });
  });
}
