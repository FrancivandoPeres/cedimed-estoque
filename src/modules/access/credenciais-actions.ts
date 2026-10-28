"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { requirePermission } from "@/modules/auth/dal";
import { verifyPassword } from "@/modules/auth/password";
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

/**
 * Confere a senha de quem está mexendo.
 *
 * É a defesa contra o cenário mais comum de todos, que não é invasão nenhuma:
 * o computador do balcão ficou destravado com o sistema aberto. Sem isto,
 * qualquer pessoa que passasse ali trocaria a senha do sistema inteiro em
 * meio minuto.
 *
 * Erra a senha, nada acontece — nem a troca, nem metade dela.
 */
async function confirmaQuemEstaMexendo(actorId: string, senha: string): Promise<boolean> {
  const [conta] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, actorId));
  if (!conta) return false;
  return verifyPassword(senha, conta.passwordHash);
}

const SENHA_ERRADA = "A sua senha não confere. A mudança não foi feita.";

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

  if (!(await confirmaQuemEstaMexendo(actor.id, parsed.data.confirmation))) {
    return { erro: SENHA_ERRADA };
  }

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

  if (!(await confirmaQuemEstaMexendo(actor.id, parsed.data.confirmation))) {
    return { erro: SENHA_ERRADA };
  }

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
