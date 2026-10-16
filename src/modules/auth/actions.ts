"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/db/client";
import { users } from "@/db/schema";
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
