import { describe, expect, it } from "vitest";
import { USER_ROLES } from "@/db/schema";
import {
  type AccessHolder,
  can,
  effectivePermissions,
  overridesFor,
  PERMISSIONS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  ROLE_RANK,
  roleCan,
} from "./permissions";

/** Atalho: alguém com exatamente o que o papel dá, sem ajuste nenhum. */
const holder = (role: (typeof USER_ROLES)[number]): AccessHolder => ({
  role,
  permissions: effectivePermissions(role),
});

describe("permissões do papel", () => {
  it("OWNER possui todas as capacidades", () => {
    for (const permission of PERMISSIONS) expect(roleCan("OWNER", permission)).toBe(true);
  });

  it("Gugu / TI possui todas as capacidades, inclusive gerenciar acessos", () => {
    for (const permission of PERMISSIONS) expect(roleCan("TI_ADMIN", permission)).toBe(true);
    expect(can(holder("TI_ADMIN"), "users:manage")).toBe(true);
  });

  it("todo papel enxerga o histórico de movimentações", () => {
    for (const role of USER_ROLES) expect(roleCan(role, "reports:read")).toBe(true);
  });

  it("FUNCIONÁRIO não gerencia estrutura nem usuários", () => {
    expect(roleCan("EMPLOYEE", "structure:manage")).toBe(false);
    expect(roleCan("EMPLOYEE", "users:manage")).toBe(false);
    expect(roleCan("EMPLOYEE", "stock:delete")).toBe(false);
  });

  it("SUPERVISOR opera o estoque e aprova, mas não mexe em acessos", () => {
    expect(roleCan("SUPERVISOR", "stock:write")).toBe(true);
    expect(roleCan("SUPERVISOR", "stock:move")).toBe(true);
    expect(roleCan("SUPERVISOR", "stock:delete")).toBe(true);
    expect(roleCan("SUPERVISOR", "status:approve")).toBe(true);
    expect(roleCan("SUPERVISOR", "reports:read")).toBe(true);
    expect(roleCan("SUPERVISOR", "users:manage")).toBe(false);
  });

  it("ADMIN administra o sistema e gerencia acesso", () => {
    expect(roleCan("ADMIN", "users:manage")).toBe(true);
    expect(roleCan("ADMIN", "structure:manage")).toBe(true);
    expect(roleCan("ADMIN", "stock:delete")).toBe(true);
  });

  /**
   * Quem é vigiado não guarda a chave do próprio registro. O livro-razão e a
   * correção de nome de cadastro ficam com o dono e com a T.I.; o resto do
   * sistema o ADMIN continua administrando como antes.
   */
  it("ADMIN não lê o livro-razão nem corrige nome de cadastro", () => {
    expect(roleCan("ADMIN", "audit:read")).toBe(false);
    expect(roleCan("ADMIN", "users:rename")).toBe(false);
  });

  it("só o dono e a T.I. leem o livro-razão e corrigem nomes", () => {
    for (const permission of ["audit:read", "users:rename"] as const) {
      expect(roleCan("OWNER", permission)).toBe(true);
      expect(roleCan("TI_ADMIN", permission)).toBe(true);
      expect(roleCan("MANAGER", permission)).toBe(false);
      expect(roleCan("SUPERVISOR", permission)).toBe(false);
      expect(roleCan("EMPLOYEE", permission)).toBe(false);
    }
  });

  it("todo papel tem permissões, rótulo e degrau definidos", () => {
    for (const role of USER_ROLES) {
      expect(ROLE_PERMISSIONS[role]).toBeDefined();
      expect(ROLE_LABELS[role]).toBeTruthy();
      expect(ROLE_RANK[role]).toBeGreaterThan(0);
    }
  });

  it("a hierarquia põe a TI no topo, acima do CEO", () => {
    expect(ROLE_RANK.TI_ADMIN).toBeGreaterThan(ROLE_RANK.OWNER);
    expect(ROLE_RANK.OWNER).toBeGreaterThan(ROLE_RANK.ADMIN);
    expect(ROLE_RANK.ADMIN).toBeGreaterThan(ROLE_RANK.EMPLOYEE);
  });

  it("a TI no topo é o que põe o acesso dela fora do alcance do CEO", () => {
    // Não existe exceção escrita: é só a hierarquia, e ela basta.
    for (const role of USER_ROLES) {
      expect(ROLE_RANK[role]).toBeLessThanOrEqual(ROLE_RANK.TI_ADMIN);
    }
  });
});

describe("permissões efetivas (papel + ajustes individuais)", () => {
  it("sem ajuste, vale exatamente o papel", () => {
    expect(effectivePermissions("EMPLOYEE")).toEqual([...ROLE_PERMISSIONS.EMPLOYEE]);
  });

  it("um ajuste concede uma capacidade que o papel não dá", () => {
    const permissions = effectivePermissions("EMPLOYEE", [
      { permission: "stock:write", granted: true },
    ]);
    expect(permissions).toContain("stock:write");
    expect(permissions).toContain("stock:read");
  });

  it("um ajuste retira uma capacidade que o papel dá", () => {
    const permissions = effectivePermissions("MANAGER", [
      { permission: "stock:delete", granted: false },
    ]);
    expect(permissions).not.toContain("stock:delete");
    expect(permissions).toContain("stock:write");
  });

  it("ajuste de capacidade inexistente é ignorado em vez de quebrar", () => {
    const permissions = effectivePermissions("EMPLOYEE", [
      { permission: "algo:inventado" as never, granted: true },
    ]);
    expect(permissions).toEqual([...ROLE_PERMISSIONS.EMPLOYEE]);
  });

  it("`can` olha as capacidades efetivas, nunca o papel puro", () => {
    const funcionarioComRelatorio: AccessHolder = {
      role: "EMPLOYEE",
      permissions: effectivePermissions("EMPLOYEE", [
        { permission: "users:manage", granted: true },
      ]),
    };
    expect(can(funcionarioComRelatorio, "users:manage")).toBe(true);
    expect(roleCan("EMPLOYEE", "users:manage")).toBe(false);
  });
});

describe("overridesFor", () => {
  it("não grava ajuste para o que o papel já entrega", () => {
    expect(overridesFor("MANAGER", ROLE_PERMISSIONS.MANAGER)).toEqual([]);
  });

  it("grava só a diferença em relação ao papel", () => {
    const desired = [...ROLE_PERMISSIONS.EMPLOYEE, "stock:write" as const];
    expect(overridesFor("EMPLOYEE", desired)).toEqual([
      { permission: "stock:write", granted: true },
    ]);
  });

  it("subir de papel apaga o ajuste que virou padrão", () => {
    // A pessoa tinha stock:write como ajuste; virando MANAGER, o papel já dá.
    const desired = effectivePermissions("EMPLOYEE", [
      { permission: "stock:write", granted: true },
    ]);
    const asManager = overridesFor("MANAGER", [...desired, "stock:delete", "status:approve"]);
    expect(asManager.find((o) => o.permission === "stock:write")).toBeUndefined();
  });
});
