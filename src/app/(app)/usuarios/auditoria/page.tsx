import type { Metadata } from "next";
import Link from "next/link";
import { RankingSaidas } from "@/components/ti/ranking-saidas";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import type { AccessAuditAction } from "@/db/schema";
import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber, plural } from "@/lib/format";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_TONES,
  describeAuditValue,
  permissionLabel,
} from "@/modules/access/labels";
import { listAccessAudit, listManagedUsers } from "@/modules/access/queries";
import { requirePermission } from "@/modules/auth/dal";
import { ROLE_SHORT_LABELS } from "@/modules/auth/permissions";
import { EXPIRY_STYLE } from "@/components/inventory/expiry-style";
import { db } from "@/db/client";
import { formatCnpj } from "@/modules/suppliers/cnpj";
import {
  isPeriodo,
  type Periodo,
  resumoDasContas,
  topFornecedores,
  topParados,
  topSaidas,
} from "@/modules/ti/queries";

export const metadata: Metadata = { title: "Gestão da T.I." };

/** Os tipos agrupados como a T.I. pergunta, não como o banco guarda. */
const GRUPOS: { chave: string; label: string; actions: AccessAuditAction[] }[] = [
  { chave: "nomes", label: "Nomes", actions: ["NAME_CHANGED", "DISPLAY_NAME_CHANGED"] },
  {
    chave: "acessos",
    label: "Perfis e permissões",
    actions: ["ROLE_CHANGED", "PERMISSION_GRANTED", "PERMISSION_REVOKED", "PERMISSION_RESET"],
  },
  { chave: "contas", label: "Situação da conta", actions: ["USER_ACTIVATED", "USER_DEACTIVATED"] },
];

const TROCA_DE_NOME: AccessAuditAction[] = ["NAME_CHANGED", "DISPLAY_NAME_CHANGED"];

export default async function GestaoTiPage({ searchParams }: PageProps<"/usuarios/auditoria">) {
  await requirePermission("audit:read");
  const { usuario, tipo, dias: diasParam } = await searchParams;

  const targetUserId = typeof usuario === "string" ? usuario : undefined;
  const grupo = GRUPOS.find((g) => g.chave === tipo);
  const dias: Periodo = isPeriodo(diasParam) ? (Number(diasParam) as Periodo) : 30;

  const [saidas, parados, fornecedores, contas, entries, people] = await Promise.all([
    topSaidas(db, dias),
    topParados(db, dias),
    topFornecedores(db, dias),
    resumoDasContas(db),
    listAccessAudit({ targetUserId, actions: grupo?.actions }),
    listManagedUsers(),
  ]);

  const filtrada = targetUserId ? people.find((p) => p.id === targetUserId) : undefined;

  /** Troca um filtro sem perder os outros. */
  const url = (next: { usuario?: string; tipo?: string; dias?: number }) => {
    const p = new URLSearchParams();
    const u = "usuario" in next ? next.usuario : targetUserId;
    const t = "tipo" in next ? next.tipo : grupo?.chave;
    const d = "dias" in next ? next.dias : dias;
    if (u) p.set("usuario", u);
    if (t) p.set("tipo", t);
    if (d && d !== 30) p.set("dias", String(d));
    const q = p.toString();
    return q ? `/usuarios/auditoria?${q}` : "/usuarios/auditoria";
  };

  const chip = (ativo: boolean) =>
    cn(
      "inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold transition-colors",
      ativo ? "border-ink bg-ink text-on-ink" : "border-line text-steel hover:border-steel hover:text-ink",
    );

  return (
    <>
      <PageHeader
        title="Gestão da T.I."
        description="Como o galpão se moveu no período e tudo o que mudou nas contas. O registro nunca é alterado nem apagado."
        actions={
          <div className="flex gap-2">
            <Link href={url({ dias: 30 })} className={chip(dias === 30)}>
              30 dias
            </Link>
            <Link href={url({ dias: 90 })} className={chip(dias === 90)}>
              90 dias
            </Link>
          </div>
        }
      />

      {/* A operação: o que sai, o que não sai, de quem vem. */}
      <div className="space-y-6">
        <Panel title="O que mais saiu" count={saidas.length}>
          {saidas.length === 0 ? (
            <EmptyState title="Nenhuma saída nesse período">
              Quando alguém retirar unidades de uma posição, o ranking se monta sozinho. Tente uma
              janela maior.
            </EmptyState>
          ) : (
            <RankingSaidas itens={saidas} />
          )}
        </Panel>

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

          <Panel title="De quem veio">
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
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-steel">
                        <span className="tabular">{formatCnpj(f.cnpj)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular">{formatNumber(f.units)} un recebidas</span>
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

        {/* O registro. */}
        <Panel
          title={filtrada ? `O que mudou na conta de ${filtrada.name}` : "Tudo o que mudou"}
          count={entries.length}
        >
          <div className="space-y-3 border-b border-line px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={url({ tipo: undefined })} className={chip(!grupo)}>
                Tudo
              </Link>
              {GRUPOS.map((g) => (
                <Link key={g.chave} href={url({ tipo: g.chave })} className={chip(grupo?.chave === g.chave)}>
                  {g.label}
                </Link>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={url({ usuario: undefined })} className={chip(!targetUserId)}>
                Todas as pessoas
              </Link>
              {people.map((person) => (
                <Link
                  key={person.id}
                  href={url({ usuario: person.id })}
                  className={chip(person.id === targetUserId)}
                >
                  {person.name}
                </Link>
              ))}
            </div>
          </div>

          {entries.length === 0 ? (
            <EmptyState title="Nenhum registro para este filtro">
              Assim que alguém trocar de nome, ganhar ou perder uma permissão, a linha aparece aqui
              — com quem fez, quem foi afetado, o antes, o depois e o motivo.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {entries.map((entry) => {
                const trocaDeNome = TROCA_DE_NOME.includes(entry.action);
                const propriaConta = entry.actorName === entry.targetName;
                return (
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
                      {entry.permission && (
                        <span className="rounded bg-floor-deep px-1.5 py-0.5 text-xs text-ink-soft">
                          {permissionLabel(entry.permission)}
                        </span>
                      )}
                      <span className="tabular text-xs text-steel">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </div>

                    <p className="mt-1.5 text-sm text-steel">
                      <span className="font-semibold text-ink">{entry.actorName}</span> (
                      {ROLE_SHORT_LABELS[entry.actorRole]}){" "}
                      {propriaConta ? "alterou a própria conta" : "alterou"}{" "}
                      {!propriaConta && (
                        <Link
                          href={`/usuarios/${entry.targetId}`}
                          className="font-semibold text-ink underline-offset-4 hover:underline"
                        >
                          {entry.targetName}
                        </Link>
                      )}
                    </p>

                    {/*
                      A troca de nome ganha linha própria com o antes e o
                      depois lado a lado, e o e-mail logo abaixo: nome muda,
                      e-mail não — é por ele que se sabe de qual conta se fala.
                    */}
                    {trocaDeNome ? (
                      <div className="mt-2 rounded-[var(--radius-panel)] bg-floor px-3.5 py-2.5">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                          <span className="text-steel line-through">
                            {describeAuditValue(entry.previousValue) || "sem nome escolhido"}
                          </span>
                          <span aria-hidden="true" className="text-steel">
                            →
                          </span>
                          <span className="font-semibold text-ink">
                            {describeAuditValue(entry.newValue) || "sem nome escolhido"}
                          </span>
                        </p>
                        <p className="mt-0.5 break-all text-xs text-steel">{entry.targetEmail}</p>
                      </div>
                    ) : (
                      entry.previousValue && (
                        <p className="mt-0.5 text-sm text-steel">
                          De {describeAuditValue(entry.previousValue)} para{" "}
                          {describeAuditValue(entry.newValue)}
                        </p>
                      )
                    )}

                    <p className="mt-1.5 text-sm text-steel">Motivo: {entry.reason}</p>
                  </li>
                );
              })}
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
