"use server";

import { eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { requireUser } from "./dal";
import { verifyPassword } from "./password";
import { checkLoginBlock, clearLoginFailures, registerLoginFailure } from "./rate-limit";
import { requestIp } from "./request-ip";
import { registrarConfirmacaoDeSenha } from "./session";

export type ConfirmarSenhaState = { erro?: string; ok?: boolean } | undefined;

const SenhaSchema = z.object({
  senha: z.string({ error: "Digite sua senha." }).min(1, { error: "Digite sua senha." }),
});

/**
 * Pede a senha de novo antes de uma ação sensível. Quem está com o celular
 * logado não passa daqui sem saber a senha: a confirmação vale por um tempo
 * curto, neste aparelho, e erros contam na mesma trava do login.
 */
export async function confirmarSenhaAction(
  _state: ConfirmarSenhaState,
  formData: FormData,
): Promise<ConfirmarSenhaState> {
  const user = await requireUser();

  const parsed = SenhaSchema.safeParse({ senha: formData.get("senha") });
  if (!parsed.success) return { erro: "Digite sua senha." };

  const ip = await requestIp();
  const bloqueio = await checkLoginBlock(db, user.email, ip);
  if (bloqueio) {
    return {
      erro: `Muitas tentativas. Tente de novo em ${bloqueio.minutesLeft} ${bloqueio.minutesLeft === 1 ? "minuto" : "minutos"}.`,
    };
  }

  const conta = await db.query.users.findFirst({ where: eq(users.id, user.id) });
  const valida = conta ? await verifyPassword(parsed.data.senha, conta.passwordHash) : false;

  if (!valida) {
    const agoraBloqueado = await registerLoginFailure(db, user.email, ip);
    return {
      erro: agoraBloqueado
        ? `Muitas tentativas. Tente de novo em ${agoraBloqueado.minutesLeft} minutos.`
        : "Senha incorreta.",
    };
  }

  await clearLoginFailures(db, user.email, ip);
  const registrada = await registrarConfirmacaoDeSenha();
  if (!registrada) return { erro: "Sua sessão expirou. Entre de novo." };
  return { ok: true };
}
