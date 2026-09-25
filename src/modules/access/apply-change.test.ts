import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { effectivePermissions } from "@/modules/auth/permissions";
import { createTestDb, type TestDb } from "@/test/test-db";
import { AccessRuleError } from "./rules";
import { applyAccessChange, countOtherActiveManagers, loadTarget } from "./apply-change";

let t: TestDb;
/** Gugu / TI, quem faz as alterações nos testes. */
let guguId: string;
let funcionarioId: string;

beforeAll(async () => {
  t = await createTestDb();

  const [gugu] = await t.db
    .insert(schema.users)
    .values({
      name: "Gugu",
      email: "gugu@cedimed.local",
      passwordHash: "x",
      role: "TI_ADMIN",
    })
    .returning({ id: schema.users.id });
  guguId = gugu.id;

  const [funcionario] = await t.db
    .insert(schema.users)
    .values({
      name: "João Silva",
      email: "joao@cedimed.local",
      passwordHash: "x",
      role: "EMPLOYEE",
    })
    .returning({ id: schema.users.id });
  funcionarioId = funcionario.id;
});

afterAll(() => t.cleanup());

const gugu = () => ({ id: guguId, role: "TI_ADMIN" as const, permissions: effectivePermissions("TI_ADMIN") });

describe("applyAccessChange", () => {
  it("concede uma permissão, grava o ajuste e registra a auditoria", async () => {
    const result = await applyAccessChange(t.db, gugu(), funcionarioId, {
      role: "EMPLOYEE",
      permissions: [...effectivePermissions("EMPLOYEE"), "stock:write"],
      active: true,
      reason: "a coordenação pediu que o João dê entrada de lote",
    });

    expect(result.changes).toHaveLength(1);
    expect(result.permissions).toContain("stock:write");

    const overrides = await t.db
      .select()
      .from(schema.userPermissions)
      .where(eq(schema.userPermissions.userId, funcionarioId));
    expect(overrides).toHaveLength(1);
    expect(overrides[0]).toMatchObject({ permission: "stock:write", granted: true });

    const audit = await t.db
      .select()
      .from(schema.accessAuditLog)
      .where(eq(schema.accessAuditLog.targetUserId, funcionarioId));
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actorId: guguId,
      action: "PERMISSION_GRANTED",
      permission: "stock:write",
      previousValue: "bloqueado",
      newValue: "permitido",
    });
    expect(audit[0].reason).toContain("coordenação");
  });

  it("o acesso concedido aparece na leitura seguinte, sem reiniciar nada", async () => {
    const target = await loadTarget(t.db, funcionarioId);
    expect(target.permissions).toContain("stock:write");
  });

  it("retirar a mesma permissão apaga o ajuste e registra a retirada", async () => {
    const result = await applyAccessChange(t.db, gugu(), funcionarioId, {
      role: "EMPLOYEE",
      permissions: effectivePermissions("EMPLOYEE"),
      active: true,
      reason: "o João saiu da função de recebimento",
    });

    expect(result.changes[0]).toMatchObject({
      action: "PERMISSION_REVOKED",
      permission: "stock:write",
    });

    const overrides = await t.db
      .select()
      .from(schema.userPermissions)
      .where(eq(schema.userPermissions.userId, funcionarioId));
    expect(overrides).toHaveLength(0);

    const audit = await t.db
      .select()
      .from(schema.accessAuditLog)
      .where(eq(schema.accessAuditLog.targetUserId, funcionarioId));
    expect(audit).toHaveLength(2);
  });

  it("subir de perfil não deixa ajuste redundante para trás", async () => {
    await applyAccessChange(t.db, gugu(), funcionarioId, {
      role: "EMPLOYEE",
      permissions: [...effectivePermissions("EMPLOYEE"), "stock:write"],
      active: true,
      reason: "cobertura temporária do recebimento",
    });

    await applyAccessChange(t.db, gugu(), funcionarioId, {
      role: "MANAGER",
      permissions: effectivePermissions("MANAGER"),
      active: true,
      reason: "promoção a gerente aprovada pela diretoria",
      confirmation: "joao@cedimed.local",
    });

    // MANAGER já dá stock:write pelo papel: o ajuste some em vez de ficar guardado.
    const overrides = await t.db
      .select()
      .from(schema.userPermissions)
      .where(eq(schema.userPermissions.userId, funcionarioId));
    expect(overrides).toHaveLength(0);

    const target = await loadTarget(t.db, funcionarioId);
    expect(target.role).toBe("MANAGER");
    expect(target.permissions).toContain("stock:write");
  });

  it("recusa a alteração e não grava nada quando a regra barra", async () => {
    const antes = await t.db.$count(schema.accessAuditLog);

    await expect(
      applyAccessChange(t.db, gugu(), funcionarioId, {
        role: "TI_ADMIN",
        permissions: effectivePermissions("TI_ADMIN"),
        active: true,
        reason: "tentativa de promover ao nível da TI",
        confirmation: "joao@cedimed.local",
      }),
    ).rejects.toBeInstanceOf(AccessRuleError);

    expect(await t.db.$count(schema.accessAuditLog)).toBe(antes);
    const target = await loadTarget(t.db, funcionarioId);
    expect(target.role).toBe("MANAGER");
  });

  it("um funcionário não consegue alterar ninguém, nem chamando direto", async () => {
    const funcionario = {
      id: funcionarioId,
      role: "EMPLOYEE" as const,
      permissions: effectivePermissions("EMPLOYEE"),
    };

    await expect(
      applyAccessChange(t.db, funcionario, guguId, {
        role: "EMPLOYEE",
        permissions: effectivePermissions("EMPLOYEE"),
        active: true,
        reason: "tentativa de rebaixar a TI",
        confirmation: "gugu@cedimed.local",
      }),
    ).rejects.toMatchObject({ code: "NOT_A_MANAGER" });
  });

  it("nem a própria TI mexe no acesso dela, nem chamando direto", async () => {
    await expect(
      applyAccessChange(t.db, gugu(), guguId, {
        role: "ADMIN",
        permissions: effectivePermissions("ADMIN"),
        active: true,
        reason: "tentativa de mexer no próprio acesso",
        confirmation: "gugu@cedimed.local",
      }),
    ).rejects.toMatchObject({ code: "SELF_MANAGEMENT" });
  });

  it("o CEO não tira acesso da TI, nem chamando a ação direto", async () => {
    const ceo = { id: t.userId, role: "OWNER" as const, permissions: effectivePermissions("OWNER") };

    await expect(
      applyAccessChange(t.db, ceo, guguId, {
        role: "EMPLOYEE",
        permissions: effectivePermissions("EMPLOYEE"),
        active: false,
        reason: "tentativa do CEO de rebaixar a TI",
        confirmation: "gugu@cedimed.local",
      }),
    ).rejects.toMatchObject({ code: "OUTRANKED" });

    // Nada mudou: a TI continua de pé.
    const alvo = await loadTarget(t.db, guguId);
    expect(alvo.role).toBe("TI_ADMIN");
    expect(alvo.active).toBe(true);
  });

  it("ninguém altera o próprio acesso, nem chamando direto", async () => {
    const ceo = { id: t.userId, role: "OWNER" as const, permissions: effectivePermissions("OWNER") };

    await expect(
      applyAccessChange(t.db, ceo, t.userId, {
        role: "ADMIN",
        permissions: effectivePermissions("ADMIN"),
        active: true,
        reason: "tentativa de mexer no próprio acesso",
        confirmation: "t@t.local",
      }),
    ).rejects.toMatchObject({ code: "SELF_MANAGEMENT" });
  });

  it("a TI altera o acesso do CEO", async () => {
    const semExcluir = effectivePermissions("OWNER").filter((p) => p !== "stock:delete");

    const result = await applyAccessChange(t.db, gugu(), t.userId, {
      role: "OWNER",
      permissions: semExcluir,
      active: true,
      reason: "a diretoria pediu para tirar a exclusão de registro do CEO",
      confirmation: "t@t.local",
    });

    expect(result.changes[0]).toMatchObject({
      action: "PERMISSION_REVOKED",
      permission: "stock:delete",
    });

    const ceo = await loadTarget(t.db, t.userId);
    expect(ceo.permissions).not.toContain("stock:delete");
    expect(ceo.role).toBe("OWNER");
  });

  it("desativar corta o acesso e fica registrado", async () => {
    const result = await applyAccessChange(t.db, gugu(), funcionarioId, {
      role: "MANAGER",
      permissions: effectivePermissions("MANAGER"),
      active: false,
      reason: "desligamento comunicado pelo RH",
      confirmation: "joao@cedimed.local",
    });

    expect(result.changes[0]).toMatchObject({ action: "USER_DEACTIVATED" });

    const [row] = await t.db
      .select({ active: schema.users.active })
      .from(schema.users)
      .where(eq(schema.users.id, funcionarioId));
    expect(row.active).toBe(false);
  });
});

describe("countOtherActiveManagers", () => {
  it("conta o OWNER do banco de teste e o Gugu, fora o alvo", async () => {
    // O usuário do template é OWNER; Gugu é TI_ADMIN. Ambos gerenciam acessos.
    expect(await countOtherActiveManagers(t.db, funcionarioId)).toBe(2);
  });

  it("não conta quem está desativado", async () => {
    expect(await countOtherActiveManagers(t.db, t.userId)).toBe(1);
  });
});
