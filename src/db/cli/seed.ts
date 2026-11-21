import { loadScriptEnv } from "./load-env";

async function main() {
  loadScriptEnv();
  // Importação dinâmica: a conexão só é criada depois que as variáveis foram carregadas.
  const { eq } = await import("drizzle-orm");
  const { db } = await import("../client");
  const { users } = await import("../schema");
  const { WAREHOUSE_LAYOUTS } = await import("@/modules/warehouse/warehouse-layout");
  const { provisionWarehouse } = await import("@/modules/warehouse/provisioning");
  const { hashPassword } = await import("@/modules/auth/password");

  // 1. Estrutura física (somente o que falta)
  for (const layout of WAREHOUSE_LAYOUTS) {
    const { warehouse, created } = await provisionWarehouse(db, layout);
    console.log(
      `Estoque ${warehouse}: +${created.corridors} corredores, +${created.levels} andares, +${created.positions} posições.`,
    );
  }

  // 2. Usuário OWNER (criado uma única vez; senha existente nunca é sobrescrita)
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD;
  const name = process.env.OWNER_NAME?.trim() || "Administrador CEDIMED";

  if (!email || !password) {
    console.warn("OWNER_EMAIL/OWNER_PASSWORD não definidos: usuário proprietário não foi criado.");
    return;
  }
  if (await db.query.users.findFirst({ where: eq(users.email, email) })) {
    console.log(`Usuário ${email} já existe.`);
    return;
  }
  if (password.length < 10) throw new Error("OWNER_PASSWORD deve ter ao menos 10 caracteres.");
  await db.insert(users).values({
    name,
    email,
    passwordHash: await hashPassword(password),
    role: "OWNER",
  });
  console.log(`Usuário proprietário ${email} criado.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
