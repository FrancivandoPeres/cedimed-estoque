"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { requirePermission } from "@/modules/auth/dal";
import { verifyPassword } from "@/modules/auth/password";
import {
  checkLoginBlock,
  clearLoginFailures,
  registerLoginFailure,
} from "@/modules/auth/rate-limit";
import { requestIp } from "@/modules/auth/request-ip";
import {
  ContaNaoEncontradaError,
  definirSenha,
  EmailEmUsoError,
  NovaSenhaSchema,
  TrocaDeEmailSchema,
  trocarEmail,
} from "./credenciais";
import { AccessRuleError } from "./rules";

/**
 * As ações da tela de logins.
 *
 * Toda uma passa por três portas, nesta ordem: a capacidade da T.I.
 * (`audit:read`), a senha de quem está mexendo, e as regras de hierarquia
 * dentro da transação. Server Action é endpoint de verdade — chamar por fora
 * da tela cai exatamente nas mesmas três.
 */

export type CredencialState =
  | { erro?: string; mensagem?: string; senhaCriada?: { nome: string; senha: string } }
  | undefined;

const Alvo = z.object({ targetUserId: z.string().min(1, { error: "Conta inválida." }) });

const SENHA_ERRADA = "A sua senha não confere. A mudança não foi feita.";

function travado(minutos: number) {
  return `Muitas tentativas. Tente de novo em ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
}

/**
 * Confere a senha de quem está mexendo, com a mesma trava do login.
 *
 * A confirmação existe contra o cenário mais comum de todos, que não é
 * invasão nenhuma: o computador do balcão ficou destravado com o sistema
 * aberto. Mas é justamente nesse cenário que ela viraria um teste de senha
 * sem limite — quem está ali já passou pela porta e pode tentar à vontade.
 * Sem contagem, a defesa custaria alguns minutos para ser vencida.
 *
 * A contagem é a do login, pela mesma chave (e-mail e origem), de propósito:
 * as duas são tentativas de adivinhar a mesma senha, e separar os contadores
 * daria o dobro de chances a quem tenta pelos dois caminhos. Travar aqui
 * tranca também a entrada, que é o que se quer.
 *
 * Devolve `null` quando a senha confere; a mensagem do erro quando não.
 */
async function confirmaQuemEstaMexendo(
  actor: { id: string; email: string },
  senha: string,
): Promise<string | null> {
  const ip = await requestIp();

  // Trava antes de conferir: nada de testar senha sem limite.
  const bloqueio = await checkLoginBlock(db, actor.email, ip);
  if (bloqueio) return travado(bloqueio.minutesLeft);

  const [conta] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, actor.id));

  if (conta && (await verifyPassword(senha, conta.passwordHash))) {
    await clearLoginFailures(db, actor.email, ip);
    return null;
  }

  const agoraTravou = await registerLoginFailure(db, actor.email, ip);
  return agoraTravou ? travado(agoraTravou.minutesLeft) : SENHA_ERRADA;
}

export async function trocarEmailAction(
  _state: CredencialState,
  formData: FormData,
): Promise<CredencialState> {
  const actor = await requirePermission("audit:read");

  const alvo = Alvo.safeParse({ targetUserId: formData.get("targetUserId") });
  if (!alvo.success) return { erro: "Conta inválida." };

  const parsed = TrocaDeEmailSchema.safeParse({
    email: formData.get("email"),
    reason: formData.get("reason"),
    confirmation: formData.get("confirmation"),
  });
  if (!parsed.success) return { erro: primeiroErro(parsed.error) };

  const recusa = await confirmaQuemEstaMexendo(actor, parsed.data.confirmation);
  if (recusa) return { erro: recusa };

  try {
    const feito = await trocarEmail(db, actor, alvo.data.targetUserId, {
      email: parsed.data.email,
      reason: parsed.data.reason,
    });
    // O e-mail aparece no topo da tela de quem está logado, em qualquer página.
    revalidatePath("/", "layout");
    return { mensagem: `O login de ${feito.nome} agora é ${feito.emailNovo}.` };
  } catch (erro) {
    return { erro: explicar(erro) };
  }
}

export async function definirSenhaAction(
  _state: CredencialState,
  formData: FormData,
): Promise<CredencialState> {
  const actor = await requirePermission("audit:read");

  const alvo = Alvo.safeParse({ targetUserId: formData.get("targetUserId") });
  if (!alvo.success) return { erro: "Conta inválida." };

  const parsed = NovaSenhaSchema.safeParse({
    senha: formData.get("senha") ?? "",
    reason: formData.get("reason"),
    confirmation: formData.get("confirmation"),
  });
  if (!parsed.success) return { erro: primeiroErro(parsed.error) };

  const recusa = await confirmaQuemEstaMexendo(actor, parsed.data.confirmation);
  if (recusa) return { erro: recusa };

  try {
    const feito = await definirSenha(db, actor, alvo.data.targetUserId, {
      senha: parsed.data.senha,
      reason: parsed.data.reason,
    });
    revalidatePath("/usuarios/logins");
    /*
      A senha volta no estado do formulário e some com ele: a tela a mostra
      uma vez e não guarda em lugar nenhum. Recarregar a página não a traz de
      volta, porque ela não está no banco — está só nesta resposta.
    */
    return { senhaCriada: { nome: feito.nome, senha: feito.senha } };
  } catch (erro) {
    return { erro: explicar(erro) };
  }
}

function primeiroErro(erro: z.ZodError): string {
  return erro.issues[0]?.message ?? "Confira os campos e tente de novo.";
}

function explicar(erro: unknown): string {
  if (
    erro instanceof AccessRuleError ||
    erro instanceof EmailEmUsoError ||
    erro instanceof ContaNaoEncontradaError
  ) {
    return erro.message;
  }
  console.error("[credenciais] falhou:", erro);
  return "Não deu para concluir. Tente de novo.";
}
