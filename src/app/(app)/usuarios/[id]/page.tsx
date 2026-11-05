import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RenameForm } from "@/components/access/rename-form";
import { Avatar } from "@/components/ui/avatar";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/format";
import { getManagedUser } from "@/modules/access/queries";
import { canRenameUser } from "@/modules/access/rename-user";
import { assignableRoles, canManageUser, grantablePermissions } from "@/modules/access/rules";
import { requirePermission } from "@/modules/auth/dal";
import { ROLE_LABELS, ROLE_SHORT_LABELS } from "@/modules/auth/permissions";
import { AccessForm } from "./access-form";

export const metadata: Metadata = { title: "Gestão de acesso" };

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
          className="inline-flex h-11 items-center gap-1.5 text-sm font-semibold text-ink underline-offset-4 hover:underline lg:h-10"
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
            createdAt: formatDate(target.createdAt),
            lastLogin: target.lastLoginAt ? formatDateTime(target.lastLoginAt) : "nunca entrou",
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

      {/*
        Fora do `editable`: corrigir nome não segue a hierarquia de acesso.
        Quem tem `users:rename` arruma o nome de qualquer conta, inclusive a
        do dono e a própria — ver rename-user.ts.
      */}
      {canRenameUser(actor) && (
        <div className="mt-6">
          <RenameForm
            targetUserId={target.id}
            currentName={target.name}
            email={target.email}
          />
        </div>
      )}
    </>
  );
}
