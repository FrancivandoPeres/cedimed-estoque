import type { Metadata } from "next";
import Link from "next/link";
import { DefinirSenha } from "@/components/ti/definir-senha";
import { TrocarEmail } from "@/components/ti/trocar-email";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { db } from "@/db/client";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { SITUACAO_DO_ACESSO } from "@/modules/access/ancoras";
import { listarLogins } from "@/modules/access/credenciais";
import { canManageUser } from "@/modules/access/rules";
import { requirePermission } from "@/modules/auth/dal";
import { ROLE_SHORT_LABELS } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Logins e senhas" };

/**
 * Quem entra no sistema, com qual e-mail.
 *
 * **A senha não aparece aqui porque não existe senha para aparecer.** O banco
 * guarda só a marca irreversível dela; nem a T.I. consegue ler a senha de
 * ninguém. O que esta tela mostra no lugar é quando a senha foi definida pela
 * última vez — e o que ela permite é criar uma nova para quem perdeu a sua.
 *
 * Tela própria, e não mais uma seção no fim da Gestão da T.I., porque a
 * pergunta que ela responde é outra: lá é "o que mudou e quem mexeu", aqui é
 * "quem entra e como". Juntas, uma esconderia a outra.
 */
export default async function LoginsPage() {
  const actor = await requirePermission("audit:read");
  const contas = await listarLogins(db);

  const ativas = contas.filter((conta) => conta.active).length;

  return (
    <>
      <PageHeader
        title="Logins e senhas"
        description="Quem entra no sistema e com qual e-mail. A senha não aparece — ela não pode ser lida por ninguém, nem por você. Quando alguém esquecer, crie uma nova aqui e entregue à pessoa."
        actions={
          <Link
            href="/usuarios/auditoria"
            className="text-sm font-semibold text-ink underline-offset-4 hover:underline"
          >
            Voltar à Gestão da T.I.
          </Link>
        }
      />

      <Panel
        title="Contas do sistema"
        count={contas.length}
        action={
          <span className="tabular text-sm text-steel">
            {ativas} ativas · {contas.length - ativas} desativadas
          </span>
        }
      >
        {contas.length === 0 ? (
          <EmptyState title="Nenhuma conta cadastrada">
            Contas são criadas pelo script <code>npm run user:create</code>.
          </EmptyState>
        ) : (
          <>
            {/* No celular, cartões; no computador, a tabela. */}
            <ul className="divide-y divide-line md:hidden">
              {contas.map((conta) => {
                const euMesmo = conta.id === actor.id;
                const podeMexer = canManageUser(actor, conta);
                return (
                  <li key={conta.id} className="px-5 py-4">
                    <p className="font-semibold">
                      {conta.name}
                      {euMesmo && <span className="ml-2 text-xs text-steel">você</span>}
                    </p>
                    <p className="tabular break-all text-sm text-steel">{conta.email}</p>
                    <p className="mt-1 text-xs text-steel">
                      {ROLE_SHORT_LABELS[conta.role]} · {situacao(conta.active)} ·{" "}
                      {ultimoAcesso(conta.lastLoginAt)}
                    </p>
                    <Acoes
                      conta={conta}
                      euMesmo={euMesmo}
                      podeMexer={podeMexer}
                      className="mt-3 flex flex-wrap gap-2"
                    />
                  </li>
                );
              })}
            </ul>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[56rem] text-left text-sm">
                <thead className="border-b border-line bg-floor text-steel">
                  <tr>
                    <th scope="col" className="px-5 py-2.5 font-semibold">
                      Pessoa
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">
                      E-mail de login
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">
                      Último acesso
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">
                      Senha
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">
                      Situação
                    </th>
                    <th scope="col" className="px-5 py-2.5 text-right font-semibold">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {contas.map((conta) => {
                    const euMesmo = conta.id === actor.id;
                    return (
                      <tr key={conta.id} className="border-t border-line first:border-t-0">
                        <td className="px-5 py-3">
                          <span className="font-semibold">{conta.name}</span>
                          {euMesmo && <span className="ml-2 text-xs text-steel">você</span>}
                          <span className="block text-xs text-steel">
                            {ROLE_SHORT_LABELS[conta.role]}
                          </span>
                        </td>
                        <td className="tabular break-all px-4 py-3 text-steel">{conta.email}</td>
                        <td className="tabular px-4 py-3">
                          <span className={cn(esquecida(conta.lastLoginAt) && "font-semibold text-attention-ink")}>
                            {ultimoAcesso(conta.lastLoginAt)}
                          </span>
                        </td>
                        <td className="tabular px-4 py-3 text-xs text-steel">
                          {conta.senhaDefinidaEm
                            ? `definida pela T.I. em ${formatDateTime(conta.senhaDefinidaEm)}`
                            : "nunca definida pela T.I."}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "text-xs font-semibold",
                              conta.active ? "text-stock" : "text-steel",
                            )}
                          >
                            {situacao(conta.active)}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Acoes
                            conta={conta}
                            euMesmo={euMesmo}
                            podeMexer={canManageUser(actor, conta)}
                            className="flex flex-wrap justify-end gap-2"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      <p className="mt-4 max-w-3xl text-sm leading-relaxed text-steel">
        Toda troca de e-mail e toda senha criada ficam registradas no livro-razão da Gestão da
        T.I. — quem fez, quando e o motivo escrito. A senha em si nunca é registrada.
      </p>
    </>
  );
}

function Acoes({
  conta,
  euMesmo,
  podeMexer,
  className,
}: {
  conta: { id: string; name: string; email: string; active: boolean };
  euMesmo: boolean;
  podeMexer: boolean;
  className: string;
}) {
  /*
    As duas razões para não haver botão são diferentes, e a tela diz qual é.
    "Não disponível" sem motivo faz quem lê achar que é defeito e tentar de
    novo amanhã.
  */
  if (euMesmo) {
    return (
      <p className={cn("text-xs text-steel", className)}>
        Ninguém mexe no próprio login.
      </p>
    );
  }
  if (!podeMexer) {
    return (
      <p className={cn("text-xs text-steel", className)}>
        Está no seu nível ou acima.
      </p>
    );
  }
  return (
    <div className={className}>
      <TrocarEmail targetUserId={conta.id} nome={conta.name} email={conta.email} />
      <DefinirSenha targetUserId={conta.id} nome={conta.name} />
      <SituacaoDoAcesso conta={conta} />
    </div>
  );
}

/**
 * Tirar o acesso de quem saiu da empresa.
 *
 * É um link, não um botão: a chave mora na gestão de acesso da pessoa, que
 * confere a hierarquia, exige o e-mail digitado por inteiro, impede desligar
 * o último que administra o sistema e grava o motivo no livro-razão. Um
 * segundo caminho até o banco repetiria tudo isso — e repetido um dia
 * diverge, que é como nasce a porta que ninguém sabia que estava aberta.
 *
 * O que faltava não era a chave, era chegar nela: ela fica no rodapé de uma
 * página de permissões, e quem vem tirar um login não vem ajustar permissão.
 * A âncora resolve isso.
 */
function SituacaoDoAcesso({ conta }: { conta: { id: string; name: string; active: boolean } }) {
  return (
    <Link
      href={`/usuarios/${conta.id}#${SITUACAO_DO_ACESSO}`}
      className={cn(
        "rounded-[var(--radius-slot)] border px-2.5 py-1.5 text-xs font-semibold transition-colors",
        conta.active
          ? "border-line text-danger hover:border-danger hover:bg-danger-soft"
          : "border-line text-ink hover:border-steel hover:bg-floor",
      )}
    >
      {conta.active ? "Desativar" : "Reativar"}
      <span className="sr-only"> o login de {conta.name}</span>
    </Link>
  );
}

function situacao(ativa: boolean) {
  return ativa ? "Ativa" : "Desativada";
}

/** Conta que ninguém usa há muito tempo é acesso esquecido — e some do radar. */
const DIAS_PARA_ESQUECIDA = 90;

function esquecida(ultimo: Date | null) {
  if (!ultimo) return true;
  const dias = (Date.now() - ultimo.getTime()) / (24 * 60 * 60 * 1000);
  return dias >= DIAS_PARA_ESQUECIDA;
}

function ultimoAcesso(ultimo: Date | null) {
  if (!ultimo) return "nunca entrou";
  const dias = Math.floor((Date.now() - ultimo.getTime()) / (24 * 60 * 60 * 1000));
  if (dias === 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}
