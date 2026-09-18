import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { uniformCorridors } from "@/config/warehouse-layout";
import type { db as Database } from "@/db/client";
import * as schema from "@/db/schema";
import { provisionWarehouse } from "@/modules/warehouse/provisioning";

/**
 * Banco de teste real (arquivo temporário), com as migrações do projeto,
 * a estrutura física informada e um usuário OWNER.
 */
export async function createTestDb({ corridors = 1, levels = 1, positions = 4 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "cedimed-test-"));
  const client = createClient({ url: `file:${join(dir, "test.db")}` });
  const db = drizzle(client, { schema }) as typeof Database;

  await migrate(db, { migrationsFolder: "./drizzle" });
  await provisionWarehouse(db, {
    code: "TESTE",
    name: "Teste",
    type: "GENERAL",
    codePrefix: null,
    corridors: uniformCorridors(corridors, levels, positions),
  });
  const [{ id: userId }] = await db
    .insert(schema.users)
    .values({ name: "Teste", email: "t@t.local", passwordHash: "x", role: "OWNER" })
    .returning({ id: schema.users.id });

  const rows = await db.select({ id: schema.positions.id, code: schema.positions.code }).from(schema.positions);
  const positionIds: Record<string, string> = Object.fromEntries(rows.map((r) => [r.code, r.id]));

  return {
    db,
    userId,
    positionIds,
    cleanup() {
      client.close();
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // No Windows o driver nativo pode manter o arquivo bloqueado até o processo terminar.
      }
    },
  };
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>;
