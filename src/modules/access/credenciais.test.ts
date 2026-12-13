import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { effectivePermissions } from "@/modules/auth/permissions";
import { verifyPassword } from "@/modules/auth/password";
import { createTestDb, type TestDb } from "@/test/test-db";
import {
  ContaNaoEncontradaError,
  definirSenha,
  EmailEmUsoError,
  gerarSenha,
  gerarSenhaDaCasa,
  listarLogins,
  SENHA_MIN,
  TAMANHO_DA_SENHA_GERADA,
  trocarEmail,
} from "./credenciais";
import { SORTEIO_NA_SENHA } from "./senha-padrao";
import { AccessRuleError, type Actor } from "./rules";

let t: TestDb;
/** A T.I., que está no topo da hierarquia e por isso alcança todo mundo. */
let ti: Actor;
let gerenteId: string;
let donoId: string;

function ator(id: string, role: schema.UserRole): Actor {
  return { id, role, permissions: effectivePermissions(role, []) };
}

beforeAll(async () => {
  t = await createTestDb();

  const [tiRow] = await t.db
    .insert(schema.users)
    .values({ name: "Gugu", email: "gugu@cedimed.local", passwordHash: "x", role: "TI_ADMIN" })
    .returning({ id: schema.users.id });
  ti = ator(tiRow.id, "TI_ADMIN");

  const [gerente] = await t.db
    .insert(schema.users)
    .values({
      name: "Marina Alves",
      email: "marina@cedimed.local",
      passwordHash: "x",
      role: "MANAGER",
    })
    .returning({ id: schema.users.id });
  gerenteId = gerente.id;

  const [dono] = await t.db
    .insert(schema.users)
    .values({ name: "Ana Souza", email: "ana@cedimed.local", passwordHash: "x", role: "OWNER" })
    .returning({ id: schema.users.id });
  donoId = dono.id;
});

afterAll(() => t.cleanup());

describe("gerarSenha", () => {
  it("tem o tamanho combinado", () => {
    expect(gerarSenha()).toHaveLength(TAMANHO_DA_SENHA_GERADA);
    expect(gerarSenha(20)).toHaveLength(20);
  });

  it("não usa caractere que se confunde ao ler em voz alta", () => {
    // A senha é ditada no balcão: 0/O e 1/l/I viram uma segunda viagem.
    const juntas = Array.from({ length: 200 }, () => gerarSenha()).join("");
    expect(juntas).not.toMatch(/[0O1lI]/);
  });

  it("não repete — senha sorteada igual duas vezes não seria sorteio", () => {
    const sorteadas = new Set(Array.from({ length: 100 }, () => gerarSenha()));
    expect(sorteadas.size).toBe(100);
  });
});

describe("gerarSenhaDaCasa", () => {
  const em2026 = new Date("2026-05-20T12:00:00.000Z");

  it("começa pelo nome e pelo ano, que se dita sem soletrar", () => {
    expect(gerarSenhaDaCasa("Bruno", em2026)).toMatch(/^Bruno2026#.{3}$/);
  });

  it("não repete: o final é sorteado de verdade", () => {
    // Sem isto o padrão seria inteiro adivinhável — o nome está na tela de
    // logins e o ano qualquer um sabe. Qualquer um entraria como qualquer um.
    // O final tem 3 caracteres (~175 mil combinações): por puro acaso, uma
    // repetição entre 100 sorteios sai em ~3% das vezes. O que o teste prova é
    // que o final varia de verdade, então aceita poucas repetições.
    const cem = new Set(Array.from({ length: 100 }, () => gerarSenhaDaCasa("Bruno", em2026)));
    expect(cem.size).toBeGreaterThanOrEqual(95);
  });

  it("nome curto não vira senha curta", () => {
    // "Ed2026#" + 3 daria 10, mas uma letra só daria 9: o sorteio cresce para
    // alcançar o mínimo, em vez de entregar menos do que a tela exige.
    const curta = gerarSenhaDaCasa("A", em2026);
    expect(curta.length).toBeGreaterThanOrEqual(SENHA_MIN);
    expect(curta.startsWith("A2026#")).toBe(true);
  });

  it("nome longo não cresce além do sorteio combinado", () => {
    const longa = gerarSenhaDaCasa("Francivando", em2026);
    expect(longa).toHaveLength("Francivando2026#".length + SORTEIO_NA_SENHA);
  });

  it("não usa caractere que se confunde ao ler em voz alta", () => {
    const juntas = Array.from({ length: 200 }, () => gerarSenhaDaCasa("Bruno", em2026))
      .map((senha) => senha.slice("Bruno2026#".length))
      .join("");
    expect(juntas).not.toMatch(/[0O1lI]/);
  });
});

describe("trocarEmail", () => {
  it("troca, registra no livro-razão e avisa a pessoa", async () => {
    const feito = await trocarEmail(t.db, ti, gerenteId, {
      email: "marina.alves@cedimed.com.br",
      reason: "Empresa trocou o domínio",
    });

    expect(feito.emailAnterior).toBe("marina@cedimed.local");
    expect(feito.emailNovo).toBe("marina.alves@cedimed.com.br");

    const [conta] = await t.db
      .select({ email: schema.users.email })
      .from(schema.users)
      .where(eq(schema.users.id, gerenteId));
    expect(conta.email).toBe("marina.alves@cedimed.com.br");

    const registro = await t.db
      .select()
      .from(schema.accessAuditLog)
      .where(eq(schema.accessAuditLog.action, "EMAIL_CHANGED"));
    expect(registro).toHaveLength(1);
    expect(registro[0].previousValue).toBe("marina@cedimed.local");
    expect(registro[0].newValue).toBe("marina.alves@cedimed.com.br");
    expect(registro[0].actorId).toBe(ti.id);

    const avisos = await t.db
      .select()
      .from(schema.userNotices)
      .where(eq(schema.userNotices.userId, gerenteId));
    expect(avisos).toHaveLength(1);
    expect(avisos[0].type).toBe("EMAIL_CHANGED_BY_TI");
    // O recado cita o e-mail novo: sem ele, a pessoa não sabe qual passou a valer.
    expect(avisos[0].detail).toBe("marina.alves@cedimed.com.br");
  });

  it("recusa e-mail que já é de outra conta", async () => {
    await expect(
      trocarEmail(t.db, ti, gerenteId, {
        email: "ana@cedimed.local",
        reason: "Teste de duplicidade",
      }),
    ).rejects.toBeInstanceOf(EmailEmUsoError);
  });

  it("recusa mexer na própria conta", async () => {
    await expect(
      trocarEmail(t.db, ti, ti.id, { email: "outro@cedimed.local", reason: "Teste" }),
    ).rejects.toBeInstanceOf(AccessRuleError);
  });

  it("recusa quem não está abaixo na hierarquia", async () => {
    const dono = ator(donoId, "OWNER");
    // O CEO não alcança a T.I., que está acima dele — a mesma regra do resto.
    await expect(
      trocarEmail(t.db, dono, ti.id, { email: "x@cedimed.local", reason: "Teste" }),
    ).rejects.toBeInstanceOf(AccessRuleError);
  });

  it("recusa conta que não existe", async () => {
    await expect(
      trocarEmail(t.db, ti, "nao-existe", { email: "x@cedimed.local", reason: "Teste" }),
    ).rejects.toBeInstanceOf(ContaNaoEncontradaError);
  });
});

describe("definirSenha", () => {
  it("a senha devolvida é a que passa a valer", async () => {
    const feito = await definirSenha(t.db, ti, gerenteId, { reason: "Esqueceu a senha" });

    expect(feito.gerada).toBe(true);
    // O nome do cadastro é "Marina Alves": a senha começa por ele, não por sorteio.
    expect(feito.senha).toMatch(new RegExp(`^Marina${new Date().getFullYear()}#`));
    const [conta] = await t.db
      .select({ hash: schema.users.passwordHash })
      .from(schema.users)
      .where(eq(schema.users.id, gerenteId));

    await expect(verifyPassword(feito.senha, conta.hash)).resolves.toBe(true);
    // A senha não fica guardada em texto em lugar nenhum: só a marca.
    expect(conta.hash).not.toContain(feito.senha);
  });

  it("aceita a senha escolhida pela T.I.", async () => {
    const feito = await definirSenha(t.db, ti, gerenteId, {
      senha: "cavalo-bateria-grampo",
      reason: "A pessoa pediu uma que ela lembre",
    });

    expect(feito.gerada).toBe(false);
    expect(feito.senha).toBe("cavalo-bateria-grampo");

    const [conta] = await t.db
      .select({ hash: schema.users.passwordHash })
      .from(schema.users)
      .where(eq(schema.users.id, gerenteId));
    await expect(verifyPassword("cavalo-bateria-grampo", conta.hash)).resolves.toBe(true);
  });

  it("derruba as sessões abertas da pessoa", async () => {
    const antes = new Date();
    await definirSenha(t.db, ti, gerenteId, { reason: "Conta comprometida" });

    const [conta] = await t.db
      .select({ corte: schema.users.sessionsValidFrom })
      .from(schema.users)
      .where(eq(schema.users.id, gerenteId));

    // Sem o corte, trocar a senha de quem saiu da empresa não tiraria o
    // acesso dela: a aba aberta seguiria trabalhando até vencer sozinha.
    expect(conta.corte).not.toBeNull();
    expect(conta.corte!.getTime()).toBeGreaterThanOrEqual(antes.getTime() - 1000);
  });

  it("registra que houve troca, nunca a senha", async () => {
    const feito = await definirSenha(t.db, ti, gerenteId, { reason: "Esqueceu de novo" });

    const registro = await t.db
      .select()
      .from(schema.accessAuditLog)
      .where(eq(schema.accessAuditLog.action, "PASSWORD_RESET"));

    expect(registro.length).toBeGreaterThan(0);
    const linhas = JSON.stringify(registro);
    expect(linhas).not.toContain(feito.senha);
  });

  it("recusa mexer na própria senha por aqui", async () => {
    await expect(
      definirSenha(t.db, ti, ti.id, { reason: "Teste" }),
    ).rejects.toBeInstanceOf(AccessRuleError);
  });
});

describe("listarLogins", () => {
  it("traz todas as contas, com e-mail e sem nenhuma senha", async () => {
    const contas = await listarLogins(t.db);
    const nomes = contas.map((c) => c.name);

    expect(nomes).toContain("Gugu");
    expect(nomes).toContain("Marina Alves");
    expect(JSON.stringify(contas)).not.toContain("passwordHash");
  });

  it("diz quando a T.I. definiu a senha pela última vez", async () => {
    const contas = await listarLogins(t.db);
    const marina = contas.find((c) => c.name === "Marina Alves");
    const ninguemMexeu = contas.find((c) => c.name === "Ana Souza");

    expect(marina?.senhaDefinidaEm).toBeInstanceOf(Date);
    expect(ninguemMexeu?.senhaDefinidaEm).toBeNull();
  });
});
