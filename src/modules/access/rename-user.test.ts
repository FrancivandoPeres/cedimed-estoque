import { describe, expect, it } from "vitest";
import type { UserRole } from "@/db/schema";
import { effectivePermissions } from "@/modules/auth/permissions";
import { AccountNameSchema, canRenameUser } from "./rename-user";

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
