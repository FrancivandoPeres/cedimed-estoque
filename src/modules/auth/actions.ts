"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/db/client";
import { accessAuditLog, users } from "@/db/schema";
import { assertNomeLivre, NomeEmUsoError } from "@/modules/access/nome-em-uso";
import { AccountNameValue } from "./account-name";
import { requireUser } from "./dal";
import { DisplayNameSchema } from "./display-name";
import { hashPassword, verifyPassword } from "./password";
import { checkLoginBlock, clearLoginFailures, registerLoginFailure } from "./rate-limit";
import { requestIp } from "./request-ip";
import { createSession, deleteSession } from "./session";
import { TrocaDeSenhaSchema, trocarMinhaSenha } from "./trocar-senha";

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

export async function logout() {
  await deleteSession();
  redirect("/login");
}

export type TrocaDeSenhaState =
  | { erro?: string; campo?: "atual" | "nova" | "repetida"; trocada?: true }
  | undefined;

/**
 * A própria pessoa troca a senha. Três portas, nesta ordem: estar logada, a
 * trava de tentativas, e a senha atual.
 *
 * A senha atual conta erros na mesma trava do login, pela mesma chave
 * (e-mail e origem): quem pegou o celular logado de outra pessoa e tenta
 * adivinhar a senha dela por aqui é travado como se tentasse pela entrada.
 *
 * Trocar a senha derruba as outras sessões da conta (o corte em
 * `trocarMinhaSenha`). Este aparelho continua dentro: a sessão dele é
 * encerrada e aberta de novo, já depois do corte.
 */
export async function trocarMinhaSenhaAction(
  _state: TrocaDeSenhaState,
  formData: FormData,
): Promise<TrocaDeSenhaState> {
  const user = await requireUser();

  const parsed = TrocaDeSenhaSchema.safeParse({
    atual: formData.get("atual") ?? "",
    nova: formData.get("nova") ?? "",
    repetida: formData.get("repetida") ?? "",
  });
  if (!parsed.success) {
    const problema = parsed.error.issues[0];
    const campo = problema?.path[0];
    return {
      erro: problema?.message ?? "Confira os campos.",
      campo: campo === "atual" || campo === "nova" || campo === "repetida" ? campo : undefined,
    };
  }

  const ip = await requestIp();
  const blocked = await checkLoginBlock(db, user.email, ip);
  if (blocked) return { erro: blockMessage(blocked.minutesLeft), campo: "atual" };

  const [conta] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, user.id));
  if (!conta || !(await verifyPassword(parsed.data.atual, conta.passwordHash))) {
    const nowBlocked = await registerLoginFailure(db, user.email, ip);
    return {
      erro: nowBlocked
        ? blockMessage(nowBlocked.minutesLeft)
        : "A senha atual não confere. A senha não foi trocada.",
      campo: "atual",
    };
  }
  await clearLoginFailures(db, user.email, ip);

  try {
    // A marca antes da transação: o bcrypt é lento de propósito.
    await trocarMinhaSenha(db, user.id, await hashPassword(parsed.data.nova));
  } catch (error) {
    console.error("Falha ao trocar a própria senha", error);
    return { erro: "Não foi possível trocar a senha agora. Tente de novo." };
  }

  /*
    A senha já mudou. Se só a sessão nova falhar, a pessoa cai no login na
    próxima tela e entra com a senha nova — dizer "não foi possível" aqui
    seria mentir sobre uma troca que aconteceu.
  */
  try {
    await deleteSession();
    await createSession({ userId: user.id, role: user.role });
  } catch (error) {
    console.error("Senha trocada, mas a sessão deste aparelho não reabriu", error);
  }

  return { trocada: true };
}

export type ProfileState = { error?: string; saved?: true } | undefined;

/**
 * A própria pessoa preenche o próprio perfil: o nome completo e o apelido.
 *
 * Mexe só na conta de quem está logado — nunca no e-mail, que é a chave do
 * login, nem na conta de outra pessoa. O apelido vazio volta ao nome do
 * cadastro, que é como se desfaz a escolha.
 *
 * **O nome do cadastro passou a ser editável pela própria pessoa.** Antes era
 * só a T.I., e a razão era boa: é o nome que assina cada movimentação. Mas
 * ninguém além da própria pessoa sabe o sobrenome dela, e exigir a T.I. para
 * isso deixava o sistema inteiro com primeiro nome só.
 *
 * O que segurava a regra continua de pé, e é por isso que abrir não a
 * derruba: toda troca vai para o livro-razão com antes, depois e autor; em
 * Movimentações o nome aparece ao lado do e-mail, que é quem de fato
 * identifica a conta; e a T.I. continua podendo corrigir o que alguém
 * escrever errado. Quem troca não troca em silêncio.
 */
export async function saveDisplayName(
  _state: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const user = await requireUser();

  /*
    O nome completo só é lido quando o formulário o manda. "Voltar a usar o
    nome do cadastro" é submit do mesmo formulário, e ali o campo vem junto —
    por isso ele é validado nos dois casos, e só o apelido é que é ignorado.
  */
  let nomeDoCadastro: string | null = null;
  if (formData.has("accountName")) {
    const parsed = AccountNameValue.safeParse(formData.get("accountName"));
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Revise o nome completo." };
    }
    nomeDoCadastro = parsed.data;
  }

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
        .select({ name: users.name, displayName: users.displayName })
        .from(users)
        .where(eq(users.id, user.id));

      if (!antes) return;

      // Nulo quando não há o que trocar — o que também deixa o tipo estreito
      // nos dois usos abaixo, sem repetir a comparação.
      const nomeNovo =
        nomeDoCadastro !== null && nomeDoCadastro !== antes.name ? nomeDoCadastro : null;
      const trocaOApelido = antes.displayName !== escolhido;
      if (nomeNovo === null && !trocaOApelido) return;

      // Dentro da transação: conferir fora deixaria a fresta em que duas
      // pessoas escolhem o mesmo nome ao mesmo tempo e as duas passam.
      if (nomeNovo !== null) await assertNomeLivre(tx, nomeNovo, user.id);

      await tx
        .update(users)
        .set({
          ...(nomeNovo !== null ? { name: nomeNovo } : {}),
          ...(trocaOApelido ? { displayName: escolhido } : {}),
        })
        .where(eq(users.id, user.id));

      // Uma linha por campo: o livro-razão é lido por coluna, e uma linha
      // misturando os dois esconderia a troca de nome dentro da de apelido.
      if (nomeNovo !== null) {
        await tx.insert(accessAuditLog).values({
          actorId: user.id,
          targetUserId: user.id,
          action: "NAME_CHANGED",
          permission: null,
          previousValue: antes.name,
          newValue: nomeNovo,
          reason: "A própria pessoa completou o nome, em Meu perfil.",
        });
      }

      if (trocaOApelido) {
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
      }
    });
  } catch (error) {
    // Nome repetido é escolha a corrigir, não falha do sistema: a pessoa
    // precisa ler o porquê para saber o que fazer com o campo.
    if (error instanceof NomeEmUsoError) return { error: error.message };
    console.error("Falha ao salvar o perfil", error);
    return { error: "Não foi possível salvar agora. Tente de novo." };
  }

  // O nome aparece no menu de todas as telas: o layout inteiro precisa refazer.
  revalidatePath("/", "layout");
  return { saved: true };
}
