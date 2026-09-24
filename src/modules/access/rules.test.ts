import { describe, expect, it } from "vitest";
import type { UserRole } from "@/db/schema";
import { effectivePermissions, type Permission } from "@/modules/auth/permissions";
import {
  type AccessChangeInput,
  AccessRuleError,
  type Actor,
  assertCanManageUser,
  assertChangeAllowed,
  assignableRoles,
  canManageUser,
  grantablePermissions,
  hasCriticalChange,
  planAccessChange,
  type TargetUser,
} from "./rules";

const actor = (role: UserRole, id = `actor-${role}`, extra: Permission[] = []): Actor => ({
  id,
  role,
  permissions: effectivePermissions(
    role,
    extra.map((permission) => ({ permission, granted: true })),
  ),
});

const target = (role: UserRole, overrides: Partial<TargetUser> = {}): TargetUser => ({
  id: `alvo-${role}`,
  name: `Alvo ${role}`,
  email: `${role.toLowerCase()}@cedimed.local`,
  role,
  active: true,
  permissions: effectivePermissions(role),
  ...overrides,
});

const change = (over: Partial<AccessChangeInput> = {}): AccessChangeInput => ({
  role: "EMPLOYEE",
  permissions: effectivePermissions("EMPLOYEE"),
  active: true,
  reason: "pedido da coordenação",
  ...over,
});

const context = { otherActiveManagers: 3 };

/** Erro esperado, com o código certo — não basta falhar, tem de falhar pelo motivo certo. */
function expectRule(code: string, run: () => unknown) {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(AccessRuleError);
    expect((error as AccessRuleError).code).toBe(code);
    return;
  }
  throw new Error(`Esperava AccessRuleError ${code}, mas nada foi recusado.`);
}

describe("quem pode mexer em quem", () => {
  it("Gugu / TI gerencia quem está abaixo dele", () => {
    const gugu = actor("TI_ADMIN");
    for (const role of ["ADMIN", "MANAGER", "SUPERVISOR", "EMPLOYEE"] as UserRole[]) {
      expect(canManageUser(gugu, target(role))).toBe(true);
    }
  });

  it("Gugu / TI não mexe no CEO", () => {
    expect(canManageUser(actor("TI_ADMIN"), target("OWNER"))).toBe(false);
    expectRule("OUTRANKED", () => assertCanManageUser(actor("TI_ADMIN"), target("OWNER")));
  });

  it("Gugu / TI não mexe em outro Gugu / TI", () => {
    expect(canManageUser(actor("TI_ADMIN"), target("TI_ADMIN"))).toBe(false);
  });

  it("ninguém mexe no próprio acesso", () => {
    const gugu = actor("TI_ADMIN", "mesmo-id");
    expect(canManageUser(gugu, target("TI_ADMIN", { id: "mesmo-id" }))).toBe(false);
    expectRule("SELF_MANAGEMENT", () =>
      assertCanManageUser(gugu, target("EMPLOYEE", { id: "mesmo-id" })),
    );
  });

  it("o CEO gerencia até a TI", () => {
    expect(canManageUser(actor("OWNER"), target("TI_ADMIN"))).toBe(true);
  });

  it("quem não tem users:manage não gerencia ninguém", () => {
    for (const role of ["ADMIN", "MANAGER", "SUPERVISOR", "EMPLOYEE"] as UserRole[]) {
      const outro = { ...actor(role), permissions: effectivePermissions(role) };
      if (role === "ADMIN") continue; // ADMIN tem a capacidade pelo papel
      expect(canManageUser(outro, target("EMPLOYEE"))).toBe(false);
      expectRule("NOT_A_MANAGER", () => assertCanManageUser(outro, target("EMPLOYEE")));
    }
  });

  it("um funcionário com users:manage por ajuste ainda esbarra na hierarquia", () => {
    const espertinho = actor("EMPLOYEE", "e1", ["users:manage"]);
    // Ganhou a capacidade, mas continua no degrau mais baixo: não alcança ninguém.
    expect(canManageUser(espertinho, target("EMPLOYEE"))).toBe(false);
    expect(canManageUser(espertinho, target("ADMIN"))).toBe(false);
  });
});

describe("papéis e capacidades que cada um pode entregar", () => {
  it("Gugu / TI atribui do ADMIN para baixo, nunca OWNER nem TI_ADMIN", () => {
    const roles = assignableRoles(actor("TI_ADMIN"));
    expect(roles).toContain("ADMIN");
    expect(roles).toContain("EMPLOYEE");
    expect(roles).not.toContain("OWNER");
    expect(roles).not.toContain("TI_ADMIN");
  });

  it("o CEO pode atribuir o perfil da TI", () => {
    expect(assignableRoles(actor("OWNER"))).toContain("TI_ADMIN");
  });

  it("só se concede o que se tem", () => {
    expect(grantablePermissions(actor("TI_ADMIN"))).toContain("users:manage");
    expect(grantablePermissions(actor("MANAGER"))).not.toContain("users:manage");
  });
});

describe("o que a alteração faz", () => {
  it("conceder uma permissão vira uma mudança só", () => {
    const changes = planAccessChange(
      target("EMPLOYEE"),
      change({ permissions: [...effectivePermissions("EMPLOYEE"), "stock:write"] }),
    );
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ action: "PERMISSION_GRANTED", permission: "stock:write" });
  });

  it("retirar uma permissão registra o antes e o depois", () => {
    const changes = planAccessChange(
      target("EMPLOYEE"),
      change({ permissions: effectivePermissions("EMPLOYEE").filter((p) => p !== "stock:move") }),
    );
    expect(changes[0]).toMatchObject({
      action: "PERMISSION_REVOKED",
      permission: "stock:move",
      previousValue: "permitido",
      newValue: "bloqueado",
    });
  });

  it("mudança de perfil e desativação são críticas", () => {
    expect(
      hasCriticalChange(
        planAccessChange(
          target("EMPLOYEE"),
          change({ role: "MANAGER", permissions: effectivePermissions("MANAGER") }),
        ),
      ),
    ).toBe(true);
    expect(hasCriticalChange(planAccessChange(target("EMPLOYEE"), change({ active: false })))).toBe(
      true,
    );
  });

  it("conceder users:manage é crítico; conceder leitura não é", () => {
    const critico = planAccessChange(
      target("EMPLOYEE"),
      change({ permissions: [...effectivePermissions("EMPLOYEE"), "users:manage"] }),
    );
    expect(hasCriticalChange(critico)).toBe(true);

    const comum = planAccessChange(
      target("MANAGER", { permissions: effectivePermissions("MANAGER") }),
      change({
        role: "MANAGER",
        permissions: effectivePermissions("MANAGER").filter((p) => p !== "reports:read"),
      }),
    );
    expect(hasCriticalChange(comum)).toBe(false);
  });

  it("nada mudou não gera mudança nenhuma", () => {
    expect(planAccessChange(target("EMPLOYEE"), change())).toEqual([]);
  });
});

describe("a porteira: assertChangeAllowed", () => {
  const gugu = actor("TI_ADMIN");
  const funcionario = target("EMPLOYEE");
  const confirmation = funcionario.email;

  it("aprova uma concessão comum com motivo", () => {
    const changes = assertChangeAllowed(
      gugu,
      funcionario,
      change({ permissions: [...effectivePermissions("EMPLOYEE"), "stock:write"] }),
      context,
    );
    expect(changes).toHaveLength(1);
  });

  it("recusa sem motivo", () => {
    expectRule("REASON_REQUIRED", () =>
      assertChangeAllowed(
        gugu,
        funcionario,
        change({ permissions: [...effectivePermissions("EMPLOYEE"), "stock:write"], reason: "  " }),
        context,
      ),
    );
  });

  it("recusa quando nada muda", () => {
    expectRule("NOTHING_TO_CHANGE", () =>
      assertChangeAllowed(gugu, funcionario, change(), context),
    );
  });

  it("recusa alteração crítica sem a confirmação por extenso", () => {
    expectRule("CONFIRMATION_REQUIRED", () =>
      assertChangeAllowed(
        gugu,
        funcionario,
        change({ role: "MANAGER", permissions: effectivePermissions("MANAGER") }),
        context,
      ),
    );
  });

  it("recusa confirmação com o e-mail errado", () => {
    expectRule("CONFIRMATION_REQUIRED", () =>
      assertChangeAllowed(
        gugu,
        funcionario,
        change({
          role: "MANAGER",
          permissions: effectivePermissions("MANAGER"),
          confirmation: "outro@cedimed.local",
        }),
        context,
      ),
    );
  });

  it("aceita a alteração crítica com a confirmação certa", () => {
    const changes = assertChangeAllowed(
      gugu,
      funcionario,
      change({ role: "MANAGER", permissions: effectivePermissions("MANAGER"), confirmation }),
      context,
    );
    expect(changes.some((c) => c.action === "ROLE_CHANGED")).toBe(true);
  });

  // ── Escalada de privilégio ───────────────────────────────────────────────

  it("não deixa atribuir um perfil no seu nível ou acima", () => {
    expectRule("ROLE_TOO_HIGH", () =>
      assertChangeAllowed(
        gugu,
        funcionario,
        change({ role: "TI_ADMIN", permissions: effectivePermissions("TI_ADMIN"), confirmation }),
        context,
      ),
    );
    expectRule("ROLE_TOO_HIGH", () =>
      assertChangeAllowed(
        gugu,
        funcionario,
        change({ role: "OWNER", permissions: effectivePermissions("OWNER"), confirmation }),
        context,
      ),
    );
  });

  it("não deixa conceder uma capacidade que quem altera não tem", () => {
    // Gerente com users:manage por ajuste: gerencia, mas não tem users:manage... tem.
    // O caso real é o inverso: quem gerencia sem ter a capacidade que quer entregar.
    const gerenteGestor = actor("MANAGER", "g1", ["users:manage"]);
    expect(gerenteGestor.permissions).not.toContain("structure:manage");

    expectRule("PERMISSION_CEILING", () =>
      assertChangeAllowed(
        gerenteGestor,
        funcionario,
        change({
          permissions: [...effectivePermissions("EMPLOYEE"), "structure:manage"],
          confirmation,
        }),
        context,
      ),
    );
  });

  it("não deixa retirar uma capacidade que quem altera não tem", () => {
    const gerenteGestor = actor("MANAGER", "g1", ["users:manage"]);
    const admin = target("ADMIN");
    // Mesmo que a hierarquia permitisse, o teto barra: MANAGER não tem structure:manage.
    expectRule("OUTRANKED", () =>
      assertChangeAllowed(
        gerenteGestor,
        admin,
        change({
          role: "ADMIN",
          permissions: effectivePermissions("ADMIN").filter((p) => p !== "structure:manage"),
          confirmation: admin.email,
        }),
        context,
      ),
    );
  });

  it("não deixa o sistema ficar sem ninguém que gerencie acessos", () => {
    const ultimoGestor = target("ADMIN", { permissions: effectivePermissions("ADMIN") });
    expectRule("LAST_MANAGER", () =>
      assertChangeAllowed(
        actor("OWNER"),
        ultimoGestor,
        change({
          role: "ADMIN",
          permissions: effectivePermissions("ADMIN").filter((p) => p !== "users:manage"),
          confirmation: ultimoGestor.email,
        }),
        { otherActiveManagers: 0 },
      ),
    );
  });

  it("desativar o último gestor também é barrado", () => {
    const ultimoGestor = target("ADMIN");
    expectRule("LAST_MANAGER", () =>
      assertChangeAllowed(
        actor("OWNER"),
        ultimoGestor,
        change({
          role: "ADMIN",
          permissions: effectivePermissions("ADMIN"),
          active: false,
          confirmation: ultimoGestor.email,
        }),
        { otherActiveManagers: 0 },
      ),
    );
  });

  it("com outro gestor ativo, a mesma alteração passa", () => {
    const gestor = target("ADMIN");
    const changes = assertChangeAllowed(
      actor("OWNER"),
      gestor,
      change({
        role: "ADMIN",
        permissions: effectivePermissions("ADMIN").filter((p) => p !== "users:manage"),
        confirmation: gestor.email,
      }),
      { otherActiveManagers: 1 },
    );
    expect(changes.some((c) => c.permission === "users:manage")).toBe(true);
  });
});
