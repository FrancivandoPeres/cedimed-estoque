import type { Metadata } from "next";
import Link from "next/link";
import { CancelarApelido } from "@/components/ti/cancelar-apelido";
import { EstadoDasCopias } from "@/components/ti/estado-das-copias";
import { LimparHistorico } from "@/components/ti/limpar-historico";
import { RankingMovimento } from "@/components/ti/ranking-movimento";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Paginacao, paginaHref } from "@/components/ui/paginacao";
import { EmptyState, Panel } from "@/components/ui/panel";
import type { AccessAuditAction } from "@/db/schema";
import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber } from "@/lib/format";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_TONES,
  describeAuditValue,
} from "@/modules/access/labels";
import { marcoDaLimpeza } from "@/modules/access/moderate-display-name";
import { listAccessAuditPage } from "@/modules/access/queries";
import { estadoDasCopias } from "@/modules/backup/estado";
import { requirePermission } from "@/modules/auth/dal";
import { ROLE_SHORT_LABELS } from "@/modules/auth/permissions";
import { db } from "@/db/client";
import { formatCnpj } from "@/modules/suppliers/cnpj";
import { formatDocument } from "@/modules/orders/order-schema";
import {
  isPeriodo,
  type Periodo,
  topClientes,
  topEntradas,
  topFornecedores,
  topSaidas,
} from "@/modules/ti/queries";

export const metadata: Metadata = { title: "Gestão da T.I." };

/**
 * Só as trocas de nome.
 *
 * O registro guarda muito mais — perfil, permissão, conta ativada ou
 * desativada —, e nada disso deixou de ser gravado. O que esta seção faz é
 * responder uma pergunta só: quem trocou qual nome. Misturar os outros tipos
 * aqui obrigaria a filtrar antes de ler, e a pergunta se perderia no meio.
 */
/*
  A marca da limpeza entra junto, de propósito: depois de limpar, a tela
  mostra um cartão dizendo que foi limpa, por quem e quando. Limpeza que não
  deixa vestígio seria o oposto do que esta seção existe para fazer.
*/
const TROCA_DE_NOME: AccessAuditAction[] = [
  "NAME_CHANGED",
  "DISPLAY_NAME_CHANGED",
  "NAME_HISTORY_CLEARED",
];

export default async function GestaoTiPage({
  searchParams,
}: PageProps<"/usuarios/auditoria">) {
  await requirePermission("audit:read");
  const params = await searchParams;
  const { dias: diasParam } = params;

  const dias: Periodo = isPeriodo(diasParam)
    ? (Number(diasParam) as Periodo)
    : 30;
  const paginaPedida = Number(
    typeof params.pagina === "string" ? params.pagina : 1,
  );

  // "?tudo=1" ignora a marca da limpeza: é a prova de que nada se perdeu.
  const verTudo = params.tudo === "1";
  const marco = verTudo ? null : await marcoDaLimpeza(db);

  const [entradas, saidas, fornecedores, clientes, historico, copias] =
    await Promise.all([
      topEntradas(db, dias),
      topSaidas(db, dias),
      topFornecedores(db, dias),
      topClientes(db, dias),
      listAccessAuditPage({
        actions: TROCA_DE_NOME,
        page:
          Number.isInteger(paginaPedida) && paginaPedida > 0 ? paginaPedida : 1,
        desde: marco,
      }),
      // Nunca lança: no pior caso devolve "não deu para conferir", e a tela abre.
      estadoDasCopias(),
    ]);
  const { entries } = historico;

  // Quantas trocas o botão "Limpar tela" faria sair da vista agora.
  const limpaveis = entries.filter(
    (e) => e.action !== "NAME_HISTORY_CLEARED",
  ).length;

  const url = (proximosDias: number) =>
    proximosDias === 30
      ? "/usuarios/auditoria"
      : `/usuarios/auditoria?dias=${proximosDias}`;

  const chip = (ativo: boolean) =>
    cn(
      "inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold transition-colors",
      ativo
        ? "border-ink bg-ink text-on-ink"
        : "border-line text-steel hover:border-steel hover:text-ink",
    );

  return (
    <>
      <PageHeader
        title="Gestão da T.I."
        description="Como o galpão se moveu no período, para quem entregou e quem trocou qual nome. O registro nunca é alterado nem apagado."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href={url(30)} className={chip(dias === 30)}>
              30 dias
            </Link>
            <Link href={url(90)} className={chip(dias === 90)}>
              90 dias
            </Link>
            {/*
              Tela própria, não mais uma seção aqui embaixo: "quem entra e
              como" é outra pergunta que "o que mudou e quem mexeu".
            */}
            <ButtonLink href="/usuarios/logins" className="ml-1">
              Logins e senhas
            </ButtonLink>
          </div>
        }
      />

      {/* A operação: o que entra, o que sai, o que não sai, de quem vem. */}
      <div className="space-y-6">
        {/*
          A saúde da cópia de segurança vem antes de tudo, de propósito: é a
          única informação desta tela que, se ninguém olhar, cobra caro depois.
        */}
        <EstadoDasCopias estado={copias} />

        {/*
          Entrada e saída lado a lado — as duas direções da porta do galpão.
          Escalas independentes, de propósito: cada bloco é medido pelo seu
          próprio líder, e por isso todo valor vem escrito. Uma barra de
          entrada do mesmo comprimento que uma de saída não quer dizer que os
          números sejam parecidos.
        */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Top 5 entrada" count={entradas.length}>
            {entradas.length === 0 ? (
              <EmptyState title="Nenhuma entrada nesse período">
                O ranking se monta sozinho conforme os lotes são cadastrados.
                Tente uma janela maior.
              </EmptyState>
            ) : (
              <RankingMovimento itens={entradas} tom="entrada" />
            )}
          </Panel>

          <Panel title="Top 5 saída" count={saidas.length}>
            {saidas.length === 0 ? (
              <EmptyState title="Nenhuma saída nesse período">
                Quando alguém retirar unidades de uma posição, o ranking se
                monta sozinho. Tente uma janela maior.
              </EmptyState>
            ) : (
              <RankingMovimento itens={saidas} tom="saida" />
            )}
          </Panel>
        </div>

        {/*
          De quem o galpão recebe e para quem ele entrega, lado a lado — as
          duas pontas de fora. Cliente conta só pedido concluído no período.
        */}
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <Panel title="Top 5 Fornecedores" count={fornecedores.length}>
            {fornecedores.length === 0 ? (
              <EmptyState title="Nenhuma entrada nesse período">
                Os fornecedores aparecem aqui conforme as notas são lançadas no
                cadastro.
              </EmptyState>
            ) : (
              <ol className="divide-y divide-line">
                {fornecedores.map((f, i) => (
                  <li
                    key={f.supplierId}
                    className="flex items-start gap-4 px-5 py-3.5"
                  >
                    <span className="font-signage tabular w-5 shrink-0 text-right text-sm font-bold text-steel">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className="truncate font-semibold text-ink">
                          {f.name}
                        </p>
                        <p className="tabular shrink-0 text-sm text-steel">
                          <span className="font-signage text-base font-bold text-ink">
                            {f.notas}
                          </span>{" "}
                          {f.notas === 1 ? "nota" : "notas"}
                        </p>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-steel">
                        <span className="tabular">
                          {f.produtos}{" "}
                          {f.produtos === 1 ? "produto" : "produtos"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular">
                          {formatNumber(f.units)} un
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular">{formatCnpj(f.cnpj)}</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>

          <Panel title="Top 5 Clientes" count={clientes.length}>
            {clientes.length === 0 ? (
              <EmptyState title="Nenhum pedido concluído nesse período">
                Os clientes aparecem aqui conforme os pedidos são concluídos.
                Tente uma janela maior.
              </EmptyState>
            ) : (
              <ol className="divide-y divide-line">
                {clientes.map((c, i) => (
                  <li key={c.customerId}>
                    <Link
                      href={`/pedidos/clientes/${c.customerId}`}
                      className="flex items-start gap-4 px-5 py-3.5 transition-colors hover:bg-floor/60"
                    >
                      <span className="font-signage tabular w-5 shrink-0 text-right text-sm font-bold text-steel">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <p className="truncate font-semibold text-ink">
                            {c.name}
                          </p>
                          <p className="tabular shrink-0 text-sm text-steel">
                            <span className="font-signage text-base font-bold text-ink">
                              {formatNumber(c.units)}
                            </span>{" "}
                            un
                          </p>
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-steel">
                          <span className="tabular">
                            {c.pedidos} {c.pedidos === 1 ? "pedido" : "pedidos"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular">
                            {c.medicamentos}{" "}
                            {c.medicamentos === 1
                              ? "medicamento"
                              : "medicamentos"}
                          </span>
                          {c.document && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular">
                                {c.document.length === 14 ? "CNPJ" : "CPF"}{" "}
                                {formatDocument(c.document)}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        {/*
          Histórico dos Nomes.

          Só trocas de nome, sem filtro nenhum. A seção responde uma pergunta
          e a responde inteira: quem trocou qual nome, em qual conta, quando e
          por quê — com os dois e-mails à vista, porque nome é justamente a
          coisa que muda aqui, e e-mail não.
        */}
        <Panel
          id="historico-dos-nomes"
          title="Histórico dos Nomes"
          count={historico.total}
          action={
            <div className="flex flex-wrap items-center gap-3">
              {/*
                O caminho de volta. Existe sempre que houve limpeza, e é ele
                que sustenta a promessa do diálogo: o que saiu da tela está a
                um clique de distância, para quem precisar conferir.
              */}
              {marco && (
                <Link
                  href="/usuarios/auditoria?tudo=1#historico-dos-nomes"
                  className="text-xs font-semibold text-ink underline-offset-4 hover:underline"
                >
                  Ver tudo, inclusive o que foi limpo
                </Link>
              )}
              {verTudo && (
                <Link
                  href="/usuarios/auditoria#historico-dos-nomes"
                  className="text-xs font-semibold text-ink underline-offset-4 hover:underline"
                >
                  Voltar à tela limpa
                </Link>
              )}
              {!verTudo && <LimparHistorico quantidade={limpaveis} />}
            </div>
          }
        >
          {entries.length === 0 ? (
            <EmptyState title="Nenhum nome foi trocado ainda">
              Quando alguém mudar como quer ser chamado, ou a T.I. corrigir o
              nome de um cadastro, a linha aparece aqui — e fica. Nada neste
              registro é alterado nem apagado.
            </EmptyState>
          ) : (
            /*
              Dois por fileira. Cada troca é um fato fechado em si — tem
              começo, meio e fim —, então vira cartão em vez de linha. Em lista
              corrida, uma única troca ocupava a largura da tela inteira e
              obrigava a rolar para ver quatro.

              A caixa interna do antes/depois saiu: o cartão já é a caixa, e
              caixa dentro de caixa pesa sem dizer nada a mais.
            */
            <ul className="grid gap-4 p-5 lg:grid-cols-2">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-col rounded-[var(--radius-panel)] border border-line bg-floor px-4 py-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-semibold",
                        AUDIT_ACTION_TONES[entry.action],
                      )}
                    >
                      {AUDIT_ACTION_LABELS[entry.action]}
                    </span>
                    <span className="tabular text-xs text-steel">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </div>

                  {/*
                    A marca da limpeza não tem antes nem depois: ela não troca
                    nome nenhum. Mostrá-la no formato dos outros cartões diria
                    "sem nome escolhido → sem nome escolhido", que é ruído.
                  */}
                  {entry.action === "NAME_HISTORY_CLEARED" ? (
                    <p className="mt-3 text-ink">
                      <span className="font-signage text-lg font-bold">
                        A tela foi limpa daqui para trás
                      </span>
                      <span className="mt-0.5 block text-sm text-steel">
                        {entry.previousValue === "1"
                          ? "1 troca saiu desta vista"
                          : `${entry.previousValue ?? 0} trocas saíram desta vista`}{" "}
                        — nenhuma foi apagada, todas continuam em &ldquo;ver
                        tudo&rdquo;.
                      </span>
                    </p>
                  ) : (
                    <>
                      {/* A troca é o assunto do cartão, então é ela que fica grande. */}
                      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span className="text-steel line-through">
                          {describeAuditValue(entry.previousValue) ||
                            "sem nome escolhido"}
                        </span>
                        <span aria-hidden="true" className="text-steel">
                          &rarr;
                        </span>
                        <span className="font-signage text-lg font-bold text-ink">
                          {describeAuditValue(entry.newValue) ||
                            "sem nome escolhido"}
                        </span>
                      </p>
                      <p className="mt-0.5 break-all text-xs text-steel">
                        na conta {entry.targetEmail}
                      </p>
                    </>
                  )}

                  {/*
                    Quem fez, pelo e-mail, depois de uma linha: é a prova, não
                    o assunto. O nome do autor é a única coisa no cartão que
                    ele mesmo pode trocar — se a prova dependesse dele, não
                    seria prova.

                    `mt-auto` encosta este bloco no rodapé do cartão para que,
                    com motivos de tamanhos diferentes, a linha divisória caia
                    na mesma altura nos dois da fileira.
                  */}
                  <div className="mt-auto border-t border-line pt-3 text-sm text-steel">
                    <p>
                      Quem fez:{" "}
                      <Link
                        href={`/usuarios/${entry.targetId}`}
                        className="font-semibold text-ink underline-offset-4 hover:underline"
                      >
                        {entry.actorName}
                      </Link>{" "}
                      ({ROLE_SHORT_LABELS[entry.actorRole]}) &middot;{" "}
                      <span className="break-all">{entry.actorEmail}</span>
                    </p>
                    <p>Motivo: {entry.reason}</p>
                  </div>

                  {/*
                    O botão só aparece quando o apelido desta linha é o que a
                    conta usa HOJE. Nas linhas antigas ele seria uma armadilha:
                    cancelaria o apelido atual achando que desfaz aquele.
                  */}
                  {entry.action === "DISPLAY_NAME_CHANGED" &&
                    entry.newValue &&
                    entry.newValue === entry.targetDisplayName && (
                      <CancelarApelido
                        targetUserId={entry.targetId}
                        apelido={entry.newValue}
                        nomeDoCadastro={entry.targetName}
                        email={entry.targetEmail}
                      />
                    )}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/*
          A âncora leva de volta ao bloco ao trocar de página. Esta tela tem
          vários assuntos acima; sem ela, quem vai para a página 2 cai no topo
          e precisa rolar de novo até onde estava lendo.
        */}
        <Paginacao
          pagina={historico.page}
          total={historico.pageCount}
          href={(n) =>
            paginaHref(params, n, {
              ancora: "historico-dos-nomes",
              base: "/usuarios/auditoria",
            })
          }
          className="mt-4"
        />
      </div>
    </>
  );
}
