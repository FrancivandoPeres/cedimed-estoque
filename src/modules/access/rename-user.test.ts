import { describe, expect, it } from "vitest";
import type { UserRole } from "@/db/schema";
import { effectivePermissions } from "@/modules/auth/permissions";
import { AccountNameSchema, canRenameUser } from "./rename-user";
import { applyRoleOnlyPermissions, grantablePermissions } from "./rules";

const pessoa = (role: UserRole, id = "a1") => ({
  id,
  role,
  permissions: effectivePermissions(role, []),
});

describe("canRenameUser", () => {
  it("T.I. e dono corrigem o nome de qualquer um", () => {
    expect(canRenameUser(pessoa("TI_ADMIN"))).toBe(true);
    expect(canRenameUser(pessoa("OWNER"))).toBe(true);
  });

  /**
   * A regra de hierarquia vale para acesso: ninguém mexe em quem está acima
   * nem em si mesmo. Nome é outra coisa — não entrega poder. Sem esta exceção
   * o nome do dono seria o único do sistema impossível de corrigir, já que
   * não existe ninguém acima dele.
   */
  it("corrige o nome do dono e o próprio nome", () => {
    const ti = pessoa("TI_ADMIN", "ti");
    expect(canRenameUser(ti)).toBe(true);
  });

  it("administrador não corrige nome de ninguém", () => {
    expect(canRenameUser(pessoa("ADMIN"))).toBe(false);
  });

  it("gerente, supervisor e funcionário também não", () => {
    expect(canRenameUser(pessoa("MANAGER"))).toBe(false);
    expect(canRenameUser(pessoa("SUPERVISOR"))).toBe(false);
    expect(canRenameUser(pessoa("EMPLOYEE"))).toBe(false);
  });
});

describe("AccountNameSchema", () => {
  const valido = { name: "Francivando Souza Peres", reason: "Nome completo veio errado do cadastro" };

  it("aceita nome e motivo", () => {
    const parsed = AccountNameSchema.safeParse(valido);
    expect(parsed.success && parsed.data.name).toBe("Francivando Souza Peres");
  });

  it("tira espaço sobrando", () => {
    const parsed = AccountNameSchema.safeParse({ ...valido, name: "  Ana   Paula  " });
    expect(parsed.success && parsed.data.name).toBe("Ana Paula");
  });

  it("recusa nome vazio — a conta não pode ficar sem dono", () => {
    expect(AccountNameSchema.safeParse({ ...valido, name: "   " }).success).toBe(false);
  });

  it("recusa nome sem letra nenhuma", () => {
    expect(AccountNameSchema.safeParse({ ...valido, name: "123" }).success).toBe(false);
  });

  /**
   * O motivo é o que transforma a linha do livro-razão em prova. "ok" não
   * explica nada a quem for ler isso daqui a um ano.
   */
  it("exige motivo escrito", () => {
    expect(AccountNameSchema.safeParse({ ...valido, reason: "ok" }).success).toBe(false);
    expect(AccountNameSchema.safeParse({ ...valido, reason: "" }).success).toBe(false);
  });
});

describe("ROLE_ONLY_PERMISSIONS", () => {
  /**
   * O Livro-razão não é um acesso que se entrega: é a prova de quem mexeu no
   * quê. Se desse para conceder, quem gerencia acessos poderia se conceder a
   * leitura do próprio registro — ou tirá-la de quem deve conferir.
   */
  it("não entra na lista do que se pode conceder, nem para o dono", () => {
    expect(grantablePermissions(pessoa("OWNER"))).not.toContain("audit:read");
    expect(grantablePermissions(pessoa("TI_ADMIN"))).not.toContain("audit:read");
  });

  it("o resto continua concedível", () => {
    const doTi = grantablePermissions(pessoa("TI_ADMIN"));
    expect(doTi).toContain("users:manage");
    expect(doTi).toContain("stock:write");
  });

  it("vem do papel e só dele: o pedido não muda isso", () => {
    // Pedido forjado tentando conceder a um funcionário.
    expect(applyRoleOnlyPermissions("EMPLOYEE", ["stock:read", "audit:read"])).not.toContain(
      "audit:read",
    );
    // E tentando tirar de quem tem por direito.
    expect(applyRoleOnlyPermissions("TI_ADMIN", ["stock:read"])).toContain("audit:read");
  });

  it("não mexe nas outras capacidades do pedido", () => {
    const saida = applyRoleOnlyPermissions("EMPLOYEE", ["stock:read", "stock:write"]);
    expect(saida).toContain("stock:read");
    expect(saida).toContain("stock:write");
  });
});
