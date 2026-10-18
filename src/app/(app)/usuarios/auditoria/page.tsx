import type { Metadata } from "next";
import Link from "next/link";
import { RankingMovimento } from "@/components/ti/ranking-movimento";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import type { AccessAuditAction } from "@/db/schema";
import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber, plural } from "@/lib/format";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_TONES,
  describeAuditValue,
} from "@/modules/access/labels";
import { listAccessAudit } from "@/modules/access/queries";
import { requirePermission } from "@/modules/auth/dal";
import { ROLE_SHORT_LABELS } from "@/modules/auth/permissions";
import { EXPIRY_STYLE } from "@/components/inventory/expiry-style";
import { db } from "@/db/client";
import { formatCnpj } from "@/modules/suppliers/cnpj";
import {
  isPeriodo,
  type Periodo,
  resumoDasContas,
  topEntradas,
  topFornecedores,
  topParados,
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
const TROCA_DE_NOME: AccessAuditAction[] = ["NAME_CHANGED", "DISPLAY_NAME_CHANGED"];

export default async function GestaoTiPage({ searchParams }: PageProps<"/usuarios/auditoria">) {
  await requirePermission("audit:read");
  const { dias: diasParam } = await searchParams;

  const dias: Periodo = isPeriodo(diasParam) ? (Number(diasParam) as Periodo) : 30;

  const [entradas, saidas, parados, fornecedores, contas, entries] = await Promise.all([
    topEntradas(db, dias),
    topSaidas(db, dias),
    topParados(db, dias),
    topFornecedores(db, dias),
    resumoDasContas(db),
    listAccessAudit({ actions: TROCA_DE_NOME }),
  ]);

  const url = (proximosDias: number) =>
    proximosDias === 30 ? "/usuarios/auditoria" : `/usuarios/auditoria?dias=${proximosDias}`;

  const chip = (ativo: boolean) =>
    cn(
      "inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold transition-colors",
      ativo ? "border-ink bg-ink text-on-ink" : "border-line text-steel hover:border-steel hover:text-ink",
    );

  return (
    <>
      <PageHeader
        title="Gestão da T.I."
        description="Como o galpão se moveu no período e quem trocou qual nome. O registro nunca é alterado nem apagado."
        actions={
          <div className="flex gap-2">
            <Link href={url(30)} className={chip(dias === 30)}>
              30 dias
            </Link>
            <Link href={url(90)} className={chip(dias === 90)}>
              90 dias
            </Link>
          </div>
        }
      />

      {/* A operação: o que entra, o que sai, o que não sai, de quem vem. */}
      <div className="space-y-6">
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
                O ranking se monta sozinho conforme os lotes são cadastrados. Tente uma janela
                maior.
              </EmptyState>
            ) : (
              <RankingMovimento itens={entradas} tom="entrada" />
            )}
          </Panel>

          <Panel title="Top 5 saída" count={saidas.length}>
            {saidas.length === 0 ? (
              <EmptyState title="Nenhuma saída nesse período">
                Quando alguém retirar unidades de uma posição, o ranking se monta sozinho. Tente
                uma janela maior.
              </EmptyState>
            ) : (
              <RankingMovimento itens={saidas} tom="saida" />
            )}
          </Panel>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Parado na prateleira">
            {parados.length === 0 ? (
              <EmptyState title="Nada parado">Tudo o que está guardado teve saída no período.</EmptyState>
            ) : (
              <ol className="divide-y divide-line">
                {parados.map((item) => {
                  const alerta = item.validade && item.validade !== "OK" ? EXPIRY_STYLE[item.validade] : null;
                  return (
                    <li key={item.medicationId} className="px-5 py-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className="truncate font-semibold text-ink">{item.name}</p>
                        <p className="tabular shrink-0 text-sm text-steel">
                          <span className="font-signage text-base font-bold text-ink">
                            {formatNumber(item.emEstoque)}
                          </span>{" "}
                          un paradas
                        </p>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-steel">
                        <span className="font-signage tabular">{item.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.diasParado === null
                            ? "nunca saiu"
                            : `sem sair há ${plural(item.diasParado, "dia", "dias")}`}
                        </span>
                        {alerta && (
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 text-[0.6875rem] font-bold",
                              alerta.soft,
                              alerta.ink,
                            )}
                          >
                            {alerta.label}
                          </span>
                        )}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>

          <Panel title="Top 5 Fornecedores" count={fornecedores.length}>
            {fornecedores.length === 0 ? (
              <EmptyState title="Nenhuma entrada nesse período">
                Os fornecedores aparecem aqui conforme as notas são lançadas no cadastro.
              </EmptyState>
            ) : (
              <ol className="divide-y divide-line">
                {fornecedores.map((f, i) => (
                  <li key={f.supplierId} className="flex items-start gap-4 px-5 py-3.5">
                    <span className="font-signage tabular w-5 shrink-0 text-right text-sm font-bold text-steel">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className="truncate font-semibold text-ink">{f.name}</p>
                        <p className="tabular shrink-0 text-sm text-steel">
                          <span className="font-signage text-base font-bold text-ink">{f.notas}</span>{" "}
                          {f.notas === 1 ? "nota" : "notas"}
                        </p>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-steel">
                        <span className="tabular">
                          {f.produtos} {f.produtos === 1 ? "produto" : "produtos"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular">{formatNumber(f.units)} un</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular">{formatCnpj(f.cnpj)}</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        {/*
          As contas não são um cartão: são uma faixa de estado, como o quadro
          de avisos na porta do galpão. Forma diferente porque o assunto é
          diferente — aqui não há ranking nenhum, só quatro números a conferir.
        */}
        <div className="flex flex-wrap gap-x-10 gap-y-4 rounded-[var(--radius-panel)] border border-line bg-surface px-5 py-4">
          <Numero valor={contas.ativas} label="contas ativas" />
          <Numero valor={contas.nuncaEntraram} label="nunca entraram" alerta={contas.nuncaEntraram > 0} />
          <Numero valor={contas.parados} label="sem entrar há 30 dias" alerta={contas.parados > 0} />
          <Numero valor={contas.travados} label="travadas por tentativa de senha" alerta={contas.travados > 0} />
        </div>

        {/*
          Histórico dos Nomes.

          Só trocas de nome, sem filtro nenhum. A seção responde uma pergunta
          e a responde inteira: quem trocou qual nome, em qual conta, quando e
          por quê — com os dois e-mails à vista, porque nome é justamente a
          coisa que muda aqui, e e-mail não.
        */}
        <Panel title="Histórico dos Nomes" count={entries.length}>
          {entries.length === 0 ? (
            <EmptyState title="Nenhum nome foi trocado ainda">
              Quando alguém mudar como quer ser chamado, ou a T.I. corrigir o nome de um cadastro,
              a linha aparece aqui — e fica. Nada neste registro é alterado nem apagado.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {entries.map((entry) => (
                <li key={entry.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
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

                  {/* O antes e o depois, e logo abaixo a conta que mudou. */}
                  <div className="mt-2 rounded-[var(--radius-panel)] bg-floor px-3.5 py-2.5">
                    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="text-steel line-through">
                        {describeAuditValue(entry.previousValue) || "sem nome escolhido"}
                      </span>
                      <span aria-hidden="true" className="text-steel">
                        &rarr;
                      </span>
                      <span className="font-signage text-lg font-bold text-ink">
                        {describeAuditValue(entry.newValue) || "sem nome escolhido"}
                      </span>
                    </p>
                    <p className="mt-0.5 break-all text-xs text-steel">
                      na conta {entry.targetEmail}
                    </p>
                  </div>

                  {/*
                    Quem fez, pelo e-mail. O nome do autor é a única coisa
                    nesta linha que ele mesmo pode trocar — se a prova
                    dependesse dele, não seria prova.
                  */}
                  <p className="mt-2 text-sm text-steel">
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
                  <p className="text-sm text-steel">Motivo: {entry.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function Numero({ valor, label, alerta }: { valor: number; label: string; alerta?: boolean }) {
  return (
    <p className="flex items-baseline gap-2">
      <span
        className={cn(
          "font-signage tabular text-2xl font-bold",
          alerta && valor > 0 ? "text-attention-ink" : "text-ink",
        )}
      >
        {valor}
      </span>
      <span className="text-sm text-steel">{label}</span>
    </p>
  );
}
