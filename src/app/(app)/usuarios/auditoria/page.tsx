import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import type { AccessAuditAction } from "@/db/schema";
import { cn } from "@/lib/cn";
import { formatDateTime, plural } from "@/lib/format";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_TONES,
  describeAuditValue,
  permissionLabel,
} from "@/modules/access/labels";
import { listAccessAudit, listManagedUsers } from "@/modules/access/queries";
import { requirePermission } from "@/modules/auth/dal";
import { ROLE_SHORT_LABELS } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Gestão da T.I." };

/**
 * Os tipos agrupados como a T.I. pergunta: "quem mudou de nome?", "quem ganhou
 * acesso?", "quem foi desligado?". Ninguém procura por `DISPLAY_NAME_CHANGED`.
 */
const GRUPOS: { chave: string; label: string; actions: AccessAuditAction[] }[] = [
  {
    chave: "nomes",
    label: "Nomes",
    actions: ["NAME_CHANGED", "DISPLAY_NAME_CHANGED"],
  },
  {
    chave: "acessos",
    label: "Perfis e permissões",
    actions: ["ROLE_CHANGED", "PERMISSION_GRANTED", "PERMISSION_REVOKED", "PERMISSION_RESET"],
  },
  {
    chave: "contas",
    label: "Situação da conta",
    actions: ["USER_ACTIVATED", "USER_DEACTIVATED"],
  },
];

export default async function AccessAuditPage({ searchParams }: PageProps<"/usuarios/auditoria">) {
  await requirePermission("audit:read");
  const { usuario, tipo } = await searchParams;
  const targetUserId = typeof usuario === "string" ? usuario : undefined;
  const grupo = GRUPOS.find((g) => g.chave === tipo);

  const [entries, people] = await Promise.all([
    listAccessAudit({ targetUserId, actions: grupo?.actions }),
    listManagedUsers(),
  ]);
  const filtered = targetUserId ? people.find((p) => p.id === targetUserId) : undefined;

  /** Mantém o outro filtro ao trocar de pessoa, e vice-versa. */
  const url = (next: { usuario?: string; tipo?: string }) => {
    const params = new URLSearchParams();
    const u = "usuario" in next ? next.usuario : targetUserId;
    const t = "tipo" in next ? next.tipo : grupo?.chave;
    if (u) params.set("usuario", u);
    if (t) params.set("tipo", t);
    const query = params.toString();
    return query ? `/usuarios/auditoria?${query}` : "/usuarios/auditoria";
  };

  const chip = (ativo: boolean) =>
    cn(
      "inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold",
      ativo ? "border-ink bg-ink text-on-ink" : "border-line text-steel hover:border-steel",
    );

  return (
    <>
      <PageHeader
        title="Gestão da T.I."
        description={
          filtered
            ? `Alterações na conta de ${filtered.name}, da mais recente para a mais antiga.`
            : "Toda alteração de nome, de perfil, de permissão e de situação já feita no sistema — de todo mundo, inclusive do dono. Nenhuma linha é alterada nem apagada."
        }
      />

      <nav aria-label="Filtrar o registro" className="mb-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-steel">Tipo</span>
          <Link href={url({ tipo: undefined })} aria-current={grupo ? undefined : "true"} className={chip(!grupo)}>
            Tudo
          </Link>
          {GRUPOS.map((g) => (
            <Link
              key={g.chave}
              href={url({ tipo: g.chave })}
              aria-current={grupo?.chave === g.chave ? "true" : undefined}
              className={chip(grupo?.chave === g.chave)}
            >
              {g.label}
            </Link>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-steel">Pessoa</span>
          <Link
            href={url({ usuario: undefined })}
            aria-current={targetUserId ? undefined : "true"}
            className={chip(!targetUserId)}
          >
            Todos
          </Link>
          {people.map((person) => (
            <Link
              key={person.id}
              href={url({ usuario: person.id })}
              aria-current={person.id === targetUserId ? "true" : undefined}
              className={chip(person.id === targetUserId)}
            >
              {person.name}
            </Link>
          ))}
        </div>
      </nav>

      <Panel>
        {entries.length === 0 ? (
          <EmptyState title="Nenhum registro para este filtro">
            Assim que alguém trocar de nome, ganhar ou perder uma permissão, o registro aparece
            aqui — com quem fez, quem foi afetado, o antes, o depois e o motivo.
          </EmptyState>
        ) : (
          <>
            <p className="border-b border-line px-5 py-2.5 text-sm text-steel">
              {plural(entries.length, "registro", "registros")}. Este histórico nunca é alterado
              nem apagado.
            </p>
            <ul className="divide-y divide-line">
              {entries.map((entry) => {
                const proprioDono = entry.actorName === entry.targetName;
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

                    <p className="mt-1.5 text-sm">
                      <span className="font-semibold text-ink">{entry.actorName}</span>
                      <span className="text-steel">
                        {" "}
                        ({ROLE_SHORT_LABELS[entry.actorRole]}){" "}
                        {proprioDono ? "alterou a própria conta" : "alterou "}
                      </span>
                      {!proprioDono && (
                        <Link
                          href={`/usuarios/${entry.targetId}`}
                          className="font-semibold text-ink underline-offset-4 hover:underline"
                        >
                          {entry.targetName}
                        </Link>
                      )}
                      {entry.previousValue || entry.newValue ? (
                        <span className="text-steel">
                          {" "}
                          — de {describeAuditValue(entry.previousValue) || "sem nome escolhido"}{" "}
                          para {describeAuditValue(entry.newValue) || "sem nome escolhido"}
                        </span>
                      ) : null}
                    </p>

                    <p className="mt-0.5 text-sm text-steel">Motivo: {entry.reason}</p>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Panel>
    </>
  );
}
