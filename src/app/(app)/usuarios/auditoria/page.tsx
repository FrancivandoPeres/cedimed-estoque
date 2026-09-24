import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { plural } from "@/lib/format";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_TONES,
  describeAuditValue,
  permissionLabel,
} from "@/modules/access/labels";
import { listAccessAudit, listManagedUsers } from "@/modules/access/queries";
import { requirePermission } from "@/modules/auth/dal";
import { ROLE_SHORT_LABELS } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Auditoria de acessos" };

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default async function AccessAuditPage({ searchParams }: PageProps<"/usuarios/auditoria">) {
  await requirePermission("users:manage");
  const { usuario } = await searchParams;
  const targetUserId = typeof usuario === "string" ? usuario : undefined;

  const [entries, people] = await Promise.all([
    listAccessAudit({ targetUserId }),
    listManagedUsers(),
  ]);
  const filtered = targetUserId ? people.find((p) => p.id === targetUserId) : undefined;

  return (
    <>
      <PageHeader
        title="Auditoria de acessos"
        description={
          filtered
            ? `Alterações de acesso de ${filtered.name}, da mais recente para a mais antiga.`
            : "Toda alteração de perfil ou de permissão feita no sistema, da mais recente para a mais antiga."
        }
      />

      <nav aria-label="Filtrar por pessoa" className="mb-6 flex flex-wrap gap-2">
        <Link
          href="/usuarios/auditoria"
          aria-current={targetUserId ? undefined : "true"}
          className={cn(
            "inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold",
            targetUserId ? "border-line text-steel hover:border-steel" : "border-ink bg-ink text-on-ink",
          )}
        >
          Todos
        </Link>
        {people.map((person) => {
          const active = person.id === targetUserId;
          return (
            <Link
              key={person.id}
              href={`/usuarios/auditoria?usuario=${person.id}`}
              aria-current={active ? "true" : undefined}
              className={cn(
                "inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold",
                active ? "border-ink bg-ink text-on-ink" : "border-line text-steel hover:border-steel",
              )}
            >
              {person.name}
            </Link>
          );
        })}
      </nav>

      <Panel>
        {entries.length === 0 ? (
          <EmptyState title="Nenhuma alteração de acesso registrada">
            Assim que alguém conceder ou retirar uma permissão, o registro aparece aqui — com quem
            fez, quem foi afetado, o antes, o depois e o motivo.
          </EmptyState>
        ) : (
          <>
            <p className="border-b border-line px-5 py-2.5 text-sm text-steel">
              {plural(entries.length, "registro", "registros")}. Este histórico nunca é alterado
              nem apagado.
            </p>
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
                    {entry.permission && (
                      <span className="rounded bg-floor-deep px-1.5 py-0.5 text-xs text-ink-soft">
                        {permissionLabel(entry.permission)}
                      </span>
                    )}
                    <span className="tabular text-xs text-steel">
                      {dateTime.format(entry.createdAt)}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm">
                    <span className="font-semibold text-ink">{entry.actorName}</span>
                    <span className="text-steel"> ({ROLE_SHORT_LABELS[entry.actorRole]}) alterou </span>
                    <Link
                      href={`/usuarios/${entry.targetId}`}
                      className="font-semibold text-ink underline-offset-4 hover:underline"
                    >
                      {entry.targetName}
                    </Link>
                    {entry.previousValue && (
                      <span className="tabular text-steel">
                        {" "}
                        — de {describeAuditValue(entry.previousValue)} para {describeAuditValue(entry.newValue)}
                      </span>
                    )}
                  </p>

                  <p className="mt-0.5 text-sm text-steel">Motivo: {entry.reason}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </>
  );
}
