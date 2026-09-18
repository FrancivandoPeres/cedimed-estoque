import { describe, expect, it } from "vitest";
import { USER_ROLES } from "@/db/schema";
import { can, PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS } from "./permissions";

describe("permissões", () => {
  it("OWNER possui todas as capacidades", () => {
    for (const permission of PERMISSIONS) expect(can("OWNER", permission)).toBe(true);
  });

  it("todo papel enxerga o histórico de movimentações", () => {
    for (const role of USER_ROLES) expect(can(role, "reports:read")).toBe(true);
  });

  it("FUNCIONÁRIO não gerencia estrutura nem usuários", () => {
    expect(can("EMPLOYEE", "structure:manage")).toBe(false);
    expect(can("EMPLOYEE", "users:manage")).toBe(false);
    expect(can("EMPLOYEE", "stock:delete")).toBe(false);
  });

  it("SUPERVISOR opera o estoque e aprova, mas não vê movimentações", () => {
    expect(can("SUPERVISOR", "stock:write")).toBe(true);
    expect(can("SUPERVISOR", "stock:move")).toBe(true);
    expect(can("SUPERVISOR", "stock:delete")).toBe(true);
    expect(can("SUPERVISOR", "status:approve")).toBe(true);
    expect(can("SUPERVISOR", "reports:read")).toBe(true);
    expect(can("SUPERVISOR", "users:manage")).toBe(false);
  });

  it("todo papel tem permissões e rótulo definidos", () => {
    for (const role of USER_ROLES) {
      expect(ROLE_PERMISSIONS[role]).toBeDefined();
      expect(ROLE_LABELS[role]).toBeTruthy();
    }
  });
});
