"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/db/client";
import { accessAuditLog, users } from "@/db/schema";
import { requireUser } from "./dal";
import { DisplayNameSchema } from "./display-name";
import { hashPassword, verifyPassword } from "./password";
import { checkLoginBlock, clearLoginFailures, registerLoginFailure } from "./rate-limit";
import { createSession, deleteSession } from "./session";

const LoginSchema = z.object({
  email: z.email({ error: "Informe um e-mail válido." }).trim().toLowerCase(),
  password: z.string().min(1, { error: "Informe a senha." }),
});

export type LoginState =
  | { errors?: { email?: string[]; password?: string[] }; message?: string; email?: string }
  | undefined;

// Hash fixo usado quando o e-mail não existe, para o tempo de resposta não revelar contas.
const dummyHash = hashPassword("cedimed-usuario-inexistente");

export async function login(_state: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      errors: z.flattenError(parsed.error).fieldErrors,
      email: String(formData.get("email") ?? ""),
    };
  }

  const { email, password } = parsed.data;
  const ip = await requestIp();

  // Trava antes de conferir a senha: nada de testar senha sem limite.
  const blocked = await checkLoginBlock(db, email, ip);
  if (blocked) {
    return { message: blockMessage(blocked.minutesLeft), email };
  }

  const user = await db.query.users.findFirst({ where: eq(users.email, email) });
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));

  if (!user || !valid || !user.active) {
    const nowBlocked = await registerLoginFailure(db, email, ip);
    return {
      message: nowBlocked
        ? blockMessage(nowBlocked.minutesLeft)
        : "E-mail ou senha incorretos.",
      email,
    };
  }

  await clearLoginFailures(db, email, ip);
  // Carimbo do último acesso: quem gerencia acessos precisa ver quem ainda usa o sistema.
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await createSession({ userId: user.id, role: user.role });
  // O aviso no endereço faz o painel receber a pessoa; some no primeiro clique.
  redirect("/?entrou=1");
}

function blockMessage(minutes: number) {
  return `Muitas tentativas. Tente de novo em ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`;
}

/** Endereço de origem informado pela Vercel; nulo quando não dá para saber. */
async function requestIp(): Promise<string | null> {
  const header = await headers();
  const forwarded = header.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || header.get("x-real-ip")?.trim();
  return ip || null;
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}

export type ProfileState = { error?: string; saved?: true } | undefined;

/**
 * A própria pessoa escolhe como quer ser chamada no sistema.
 *
 * Mexe só no nome de tratamento de quem está logado — nunca no e-mail, que é
 * a chave do login, nem na conta de outra pessoa. Campo vazio volta ao nome
 * da conta, que é como se desfaz a escolha.
 */
export async function saveDisplayName(
  _state: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const user = await requireUser();

  // "voltar a usar este": apaga a escolha e o nome do cadastro volta a valer.
  // É um botão à parte porque limpar o campo e salvar não é óbvio para quem
  // só quer desfazer.
  let escolhido: string | null = null;
  if (!formData.has("usarNomeDoCadastro")) {
    const parsed = DisplayNameSchema.safeParse({ displayName: formData.get("displayName") });
    if (!parsed.success) {
      const { fieldErrors, formErrors } = z.flattenError(parsed.error);
      return { error: fieldErrors.displayName?.[0] ?? formErrors[0] ?? "Revise o nome." };
    }
    escolhido = parsed.data.displayName;
  }

  try {
    /**
     * A troca e o registro na mesma transação. Trocar de nome é coisa miúda
     * perto de mexer em permissão, mas é a pessoa mudando como os outros a
     * veem — e o livro-razão existe para a T.I. não descobrir isso de
     * surpresa. Quem troca não troca em silêncio.
     */
    await db.transaction(async (tx) => {
      const [antes] = await tx
        .select({ displayName: users.displayName })
        .from(users)
        .where(eq(users.id, user.id));

      if (!antes || antes.displayName === escolhido) return;

      await tx.update(users).set({ displayName: escolhido }).where(eq(users.id, user.id));
      await tx.insert(accessAuditLog).values({
        actorId: user.id,
        targetUserId: user.id,
        action: "DISPLAY_NAME_CHANGED",
        permission: null,
        previousValue: antes.displayName,
        newValue: escolhido,
        reason: escolhido
          ? "Escolha da própria pessoa, em Meu perfil."
          : "Voltou a usar o nome do cadastro, em Meu perfil.",
      });
    });
  } catch (error) {
    console.error("Falha ao salvar o nome de tratamento", error);
    return { error: "Não foi possível salvar agora. Tente de novo." };
  }

  // O nome aparece no menu de todas as telas: o layout inteiro precisa refazer.
  revalidatePath("/", "layout");
  return { saved: true };
}
