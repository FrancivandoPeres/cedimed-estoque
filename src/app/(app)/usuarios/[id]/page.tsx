import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_TONES,
  describeAuditValue,
  permissionLabel,
} from "@/modules/access/labels";
import { getManagedUser, listAccessAudit } from "@/modules/access/queries";
import { assignableRoles, canManageUser, grantablePermissions } from "@/modules/access/rules";
import { requirePermission } from "@/modules/auth/dal";
import { ROLE_LABELS, ROLE_SHORT_LABELS } from "@/modules/auth/permissions";
import { AccessForm } from "./access-form";

export const metadata: Metadata = { title: "Gestão de acesso" };

const dateOnly = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default async function UserAccessPage({ params }: PageProps<"/usuarios/[id]">) {
  const actor = await requirePermission("users:manage");
  const { id } = await params;

  const target = await getManagedUser(id);
  if (!target) notFound();

  /**
   * A mesma regra do servidor decide se esta tela abre para edição. Sem isto,
   * bastaria adivinhar a URL para mexer em alguém fora do seu alcance — e a
   * recusa só apareceria na hora de salvar, tarde demais.
   */
  const editable = canManageUser(actor, target);
  const history = await listAccessAudit({ targetUserId: target.id, limit: 20 });

  /** Por que esta tela abriu só para leitura. */
  const blocked =
    target.id === actor.id
      ? {
          title: "Este é o seu próprio acesso.",
          explanation:
            "Ninguém altera o próprio acesso — nem para se promover, nem para se trancar para fora por engano. Peça a quem está acima de você na hierarquia.",
        }
      : {
          title: `${ROLE_LABELS[target.role]} está no seu nível ou acima.`,
          explanation:
            "Você só altera o acesso de quem está abaixo de você na hierarquia. Nada aqui pode ser concedido nem retirado por você.",
        };

  return (
    <>
      {/* Cabeçalho próprio: a identidade da pessoa vem antes de qualquer escolha. */}
      <header className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={target.name} muted={!target.active} className="size-14 text-lg" />
          <div className="min-w-0">
            <h1 className="font-signage truncate text-3xl font-bold text-ink">{target.name}</h1>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-steel">
              <span className="truncate">{target.email}</span>
              <span aria-hidden="true">·</span>
              <span className="rounded-full bg-floor-deep px-2 py-0.5 text-xs font-semibold text-ink-soft">
                {ROLE_SHORT_LABELS[target.role]}
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  target.active ? "bg-stock-soft text-stock" : "bg-danger-soft text-danger",
                )}
              >
                {target.active ? "ativo" : "desativado"}
              </span>
              {target.overrideCount > 0 && (
                <span className="rounded-full bg-signal-soft px-2 py-0.5 text-xs font-semibold text-attention-ink">
                  {target.overrideCount} ajuste{target.overrideCount > 1 ? "s" : ""}
                </span>
              )}
            </p>
          </div>
        </div>

        <Link
          href="/usuarios"
          className="inline-flex h-10 items-center gap-1.5 text-sm font-semibold text-ink underline-offset-4 hover:underline"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="size-4"
          >
            <path d="M19 12H6M11 6l-6 6 6 6" />
          </svg>
          Voltar para a matriz
        </Link>
      </header>

      {editable ? (
        <AccessForm
          target={{
            id: target.id,
            name: target.name,
            email: target.email,
            role: target.role,
            active: target.active,
            permissions: target.permissions,
          }}
          identity={{
            createdAt: dateOnly.format(target.createdAt),
            lastLogin: target.lastLoginAt ? dateTime.format(target.lastLoginAt) : "nunca entrou",
            overrideCount: target.overrideCount,
          }}
          assignableRoles={assignableRoles(actor)}
          grantablePermissions={grantablePermissions(actor)}
        />
      ) : (
        <Panel>
          <div className="px-5 py-6">
            <p className="font-semibold text-ink">{blocked.title}</p>
            <p className="mt-1 max-w-prose text-sm text-steel">{blocked.explanation}</p>
          </div>
        </Panel>
      )}

      <Panel
        title="Histórico deste acesso"
        className="mt-6"
        action={
          <Link
            href={`/usuarios/auditoria?usuario=${target.id}`}
            className="text-sm font-semibold text-ink underline-offset-4 hover:underline"
          >
            Ver tudo
          </Link>
        }
      >
        {history.length === 0 ? (
          <p className="px-5 py-6 text-sm text-steel">
            Nenhuma alteração de acesso registrada para esta pessoa.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {history.map((entry) => (
              <li key={entry.id} className="px-5 py-3">
                <p className="flex flex-wrap items-center gap-2">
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
                    {dateTime.format(entry.createdAt)} · por {entry.actorName}
                  </span>
                </p>
                <p className="mt-0.5 text-sm text-steel">
                  {entry.previousValue && (
                    <span className="tabular">
                      {describeAuditValue(entry.previousValue)} → {describeAuditValue(entry.newValue)} ·{" "}
                    </span>
                  )}
                  {entry.reason}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
