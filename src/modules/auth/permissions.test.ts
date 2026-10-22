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
  /**
   * O dono manda em tudo, menos no que é da T.I.: a tela que registra os
   * passos dele, e desfazer estrutura do galpão. Quem é vigiado não guarda a
   * chave do próprio registro — e isso vale para o dono antes de valer para
   * qualquer outro.
   */
  it("OWNER tem tudo, menos o que é da T.I.", () => {
    /*
     * Escrita à mão de propósito, e não derivada de DA_TI: assim cada
     * capacidade nova que vire da T.I. quebra este teste e obriga alguém a
     * decidir, em vez de entrar na lista sem ninguém olhar.
     */
    const daTI = ["audit:read", "structure:remove", "users:moderate-name"] as const;
    for (const permission of PERMISSIONS) {
      if (daTI.includes(permission as (typeof daTI)[number])) continue;
      expect(roleCan("OWNER", permission)).toBe(true);
    }
    for (const permission of daTI) expect(roleCan("OWNER", permission)).toBe(false);
  });

  /**
   * A T.I. administra o sistema inteiro — menos o que é da empresa e não do
   * sistema. O dono é o único acima dela, e o relatório que sai em papel é
   * dele.
   */
  it("Gugu / TI administra tudo, inclusive acessos", () => {
    for (const permission of PERMISSIONS) {
      if (permission === "reports:export") continue;
      expect(roleCan("TI_ADMIN", permission)).toBe(true);
    }
    expect(can(holder("TI_ADMIN"), "users:manage")).toBe(true);
  });

  /**
   * Este é o furo que trancou o dono para fora da Gestão da T.I.: havia um
   * ajuste individual bloqueando audit:read no Bruno, de antes de a
   * capacidade virar do papel. Eu tinha protegido só a gravação, então o
   * ajuste velho seguia valendo calado.
   */
  it("ajuste individual não retira capacidade de papel", () => {
    expect(
      effectivePermissions("OWNER", [{ permission: "reports:export", granted: false }]),
    ).toContain("reports:export");
    expect(
      effectivePermissions("TI_ADMIN", [{ permission: "audit:read", granted: false }]),
    ).toContain("audit:read");
  });

  it("ajuste individual também não concede capacidade de papel", () => {
    const concedido = effectivePermissions("EMPLOYEE", [
      { permission: "audit:read", granted: true },
      { permission: "reports:export", granted: true },
    ]);
    expect(concedido).not.toContain("audit:read");
    expect(concedido).not.toContain("reports:export");
  });

  it("as outras capacidades continuam aceitando ajuste individual", () => {
    const comAjuste = effectivePermissions("EMPLOYEE", [
      { permission: "stock:write", granted: true },
      { permission: "reports:read", granted: false },
    ]);
    expect(comAjuste).toContain("stock:write");
    expect(comAjuste).not.toContain("reports:read");
  });

  it("o dono é o único que tem absolutamente tudo", () => {
    const soDoDono = PERMISSIONS.filter((p) => !roleCan("TI_ADMIN", p));
    expect(soDoDono).toEqual(["reports:export"]);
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

  /**
   * O relatório sai do sistema e circula fora dele — reunião, contador,
   * banco. Quem opera o galpão não precisa disso para trabalhar, e a T.I.
   * administra o sistema mas a empresa não é dela.
   */
  it("só o dono baixa o relatório da operação", () => {
    expect(roleCan("OWNER", "reports:export")).toBe(true);
    expect(roleCan("TI_ADMIN", "reports:export")).toBe(false);
    expect(roleCan("ADMIN", "reports:export")).toBe(false);
    expect(roleCan("MANAGER", "reports:export")).toBe(false);
    expect(roleCan("SUPERVISOR", "reports:export")).toBe(false);
    expect(roleCan("EMPLOYEE", "reports:export")).toBe(false);
  });

  it("ver movimentações na tela continua sendo de todos", () => {
    // reports:read e reports:export são coisas diferentes: consultar o
    // histórico é do dia a dia; tirar papel da empresa não é.
    expect(roleCan("EMPLOYEE", "reports:read")).toBe(true);
    expect(roleCan("EMPLOYEE", "reports:export")).toBe(false);
  });

  it("a Gestão da T.I. é só da T.I. — nem o dono entra", () => {
    expect(roleCan("TI_ADMIN", "audit:read")).toBe(true);
    for (const role of ["OWNER", "ADMIN", "MANAGER", "SUPERVISOR", "EMPLOYEE"] as const) {
      expect(roleCan(role, "audit:read")).toBe(false);
    }
  });

  /**
   * Acrescentar e remover são dois poderes, e a divisão é o ponto: a empresa
   * monta estante nova e quem está no galpão cadastra no mesmo dia. Mexer na
   * estrutura já existente — e remover, que o sistema não oferece a ninguém —
   * fica acima do gerente.
   */
  it("GERENTE acrescenta corredor, mas não gerencia a estrutura", () => {
    expect(roleCan("MANAGER", "structure:extend")).toBe(true);
    expect(roleCan("MANAGER", "structure:manage")).toBe(false);
  });

  it("acrescentar corredor é do gerente para cima", () => {
    for (const role of ["OWNER", "TI_ADMIN", "ADMIN", "MANAGER"] as const) {
      expect(roleCan(role, "structure:extend")).toBe(true);
    }
    // Supervisor e funcionário operam o estoque que existe; não o criam.
    for (const role of ["SUPERVISOR", "EMPLOYEE"] as const) {
      expect(roleCan(role, "structure:extend")).toBe(false);
    }
  });

  /**
   * O par que governa a estrutura: o galpão cresce pela mão de quem opera e
   * encolhe só pela mão de quem cuida do sistema. Nem o dono remove.
   */
  it("remover corredor é só da T.I. — nem o dono tem", () => {
    expect(roleCan("TI_ADMIN", "structure:remove")).toBe(true);
    for (const role of ["OWNER", "ADMIN", "MANAGER", "SUPERVISOR", "EMPLOYEE"] as const) {
      expect(roleCan(role, "structure:remove")).toBe(false);
    }
  });

  it("quem acrescenta corredor não ganha de brinde o poder de remover", () => {
    for (const role of ["OWNER", "ADMIN", "MANAGER"] as const) {
      expect(roleCan(role, "structure:extend")).toBe(true);
      expect(roleCan(role, "structure:remove")).toBe(false);
    }
  });

  /**
   * Capacidade de papel: não se concede nem se retira por ajuste individual.
   * Sem isso, quem gerencia acessos poderia se dar o poder de apagar
   * estrutura, que é justamente o que a regra tira das mãos dele.
   */
  it("remover corredor não se concede por ajuste individual", () => {
    const permissions = effectivePermissions("OWNER", [
      { permission: "structure:remove", granted: true },
    ]);
    expect(permissions).not.toContain("structure:remove");
  });

  it("corrigir nome de cadastro continua com o dono e com a T.I.", () => {
    expect(roleCan("OWNER", "users:rename")).toBe(true);
    expect(roleCan("TI_ADMIN", "users:rename")).toBe(true);
    for (const role of ["ADMIN", "MANAGER", "SUPERVISOR", "EMPLOYEE"] as const) {
      expect(roleCan(role, "users:rename")).toBe(false);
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
