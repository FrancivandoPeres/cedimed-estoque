import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { uniformCorridors } from "@/modules/warehouse/warehouse-layout";
import type { db as Database } from "@/db/client";
import * as schema from "@/db/schema";
import { provisionWarehouse } from "@/modules/warehouse/provisioning";

/**
 * Banco de teste real: PGlite é o próprio Postgres rodando dentro do processo,
 * então os testes exercitam o mesmo SQL que roda no Supabase — sem precisar de
 * servidor. Cada teste recebe uma instância limpa, com as migrações do projeto,
 * a estrutura física informada e um usuário OWNER.
 */

interface Layout {
  corridors: number;
  levels: number;
  positions: number;
}

interface Template {
  /** Cópia do banco já migrado e povoado, pronta para ser carregada. */
  data: ArrayBuffer;
  userId: string;
  positionIds: Record<string, string>;
}

/**
 * Subir o Postgres do zero custa ~2s; carregar uma cópia pronta custa ~0,5s.
 * Montamos o banco uma vez por formato de estoque e reaproveitamos a cópia.
 */
const templates = new Map<string, Promise<Template>>();

async function buildTemplate(layout: Layout): Promise<Template> {
  const client = new PGlite();
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "./drizzle" });

  const db = pglite as unknown as typeof Database;
  await provisionWarehouse(db, {
    code: "TESTE",
    name: "Teste",
    type: "GENERAL",
    codePrefix: null,
    corridors: uniformCorridors(layout.corridors, layout.levels, layout.positions),
  });
  const [{ id: userId }] = await db
    .insert(schema.users)
    .values({ name: "Teste", email: "t@t.local", passwordHash: "x", role: "OWNER" })
    .returning({ id: schema.users.id });

  const rows = await db
    .select({ id: schema.positions.id, code: schema.positions.code })
    .from(schema.positions);

  const dump = await client.dumpDataDir("none");
  const data = await dump.arrayBuffer();
  await client.close();

  return {
    data,
    userId,
    positionIds: Object.fromEntries(rows.map((r) => [r.code, r.id])),
  };
}

export async function createTestDb({ corridors = 1, levels = 1, positions = 4 } = {}) {
  const layout = { corridors, levels, positions };
  const key = `${corridors}x${levels}x${positions}`;

  let template = templates.get(key);
  if (!template) {
    template = buildTemplate(layout);
    templates.set(key, template);
  }
  const { data, userId, positionIds } = await template;

  const client = await PGlite.create({ loadDataDir: new Blob([data]) });
  // O restante do código fala com o driver de produção; a API é a mesma.
  const db = drizzle(client, { schema }) as unknown as typeof Database;

  return {
    db,
    userId,
    positionIds,
    async cleanup() {
      await client.close();
    },
  };
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>;
