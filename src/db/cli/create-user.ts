import { loadScriptEnv } from "./load-env";

/**
 * Cria um acesso ao sistema (enquanto não existe tela de usuários).
 *
 *   npm run user:create -- --nome "Francivalter" --email pessoa@cedimed.local --senha "..." --papel EMPLOYEE
 *
 * Os papéis aceitos são os de `USER_ROLES` (o erro os lista quando você erra).
 * A senha é gravada com bcrypt. Nunca sobrescreve um usuário existente.
 *
 * Depois que existe alguém com `users:manage`, o caminho normal é a tela
 * /usuarios — este script é a porta de entrada e o resgate, não o dia a dia.
 */
function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  loadScriptEnv();
  const { eq } = await import("drizzle-orm");
  const { db } = await import("../client");
  const { USER_ROLES, users } = await import("../schema");
  const { hashPassword } = await import("@/modules/auth/password");
  const { ROLE_LABELS } = await import("@/modules/auth/permissions");

  const name = arg("nome")?.trim();
  const email = arg("email")?.trim().toLowerCase();
  const password = arg("senha");
  const role = (arg("papel") ?? "EMPLOYEE").toUpperCase();

  if (!name || !email || !password) {
    throw new Error('Informe --nome, --email e --senha (e opcionalmente --papel).');
  }
  if (!USER_ROLES.includes(role as (typeof USER_ROLES)[number])) {
    throw new Error(`Papel inválido: ${role}. Use um destes: ${USER_ROLES.join(", ")}.`);
  }
  if (password.length < 10) throw new Error("A senha deve ter ao menos 10 caracteres.");

  if (await db.query.users.findFirst({ where: eq(users.email, email) })) {
    throw new Error(`Já existe um acesso com o e-mail ${email}.`);
  }

  const [created] = await db
    .insert(users)
    .values({
      name,
      email,
      passwordHash: await hashPassword(password),
      role: role as (typeof USER_ROLES)[number],
    })
    .returning({ id: users.id, name: users.name, email: users.email, role: users.role });

  console.log(`Acesso criado: ${created.name} <${created.email}> — ${ROLE_LABELS[created.role]}.`);
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exit(1);
});
