import type { Metadata } from "next";
import { AccessMatrix, type MatrixRow } from "@/components/access/access-matrix";
import { NAV_ITEMS } from "@/components/shell/navigation";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { formatNumber, plural } from "@/lib/format";
import { listManagedUsers } from "@/modules/access/queries";
import { canManageUser } from "@/modules/access/rules";
import { requirePermission } from "@/modules/auth/dal";

export const metadata: Metadata = { title: "Usuários e acessos" };

export default async function UsersPage() {
  const actor = await requirePermission("users:manage");
  const people = await listManagedUsers();

  const rows: MatrixRow[] = people.map((person) => ({
    ...person,
    editable: canManageUser(actor, person),
    self: person.id === actor.id,
  }));

  const active = rows.filter((p) => p.active).length;
  const adjusted = rows.filter((p) => p.overrideCount > 0).length;
  const managers = rows.filter((p) => p.permissions.includes("users:manage")).length;

  const summary = [
    {
      label: "Pessoas com acesso",
      value: formatNumber(rows.length),
      detail: `${active} ativas`,
      bar: "bg-ink",
    },
    {
      label: "Gerenciam acessos",
      value: formatNumber(managers),
      detail: managers === 1 ? "só uma pessoa" : "pessoas",
      // Uma só é risco de travar o sistema; nenhuma seria impossível (há trava).
      bar: managers > 1 ? "bg-stock" : "bg-attention",
      tone: managers > 1 ? undefined : "text-attention-ink",
    },
    {
      label: "Com ajuste individual",
      value: formatNumber(adjusted),
      detail: "fora do que o perfil dá",
      bar: adjusted > 0 ? "bg-attention" : "bg-line",
    },
  ];

  return (
    <>
      <PageHeader
        title="Usuários e acessos"
        description={`${plural(rows.length, "pessoa", "pessoas")} e as ${NAV_ITEMS.length} telas do sistema. O visto diz quem abre o quê.`}
        actions={
          <ButtonLink href="/usuarios/auditoria" variant="secondary">
            Auditoria de acessos
          </ButtonLink>
        }
      />

      <dl className="mb-6 grid gap-3 sm:grid-cols-3">
        {summary.map((card) => (
          <div
            key={card.label}
            className="flex items-center gap-3 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3"
          >
            <span aria-hidden="true" className={cn("h-10 w-1.5 rounded-full", card.bar)} />
            <div className="min-w-0">
              <dt className="text-sm text-steel">{card.label}</dt>
              <dd
                className={cn(
                  "font-signage tabular text-2xl font-bold leading-tight",
                  card.tone,
                )}
              >
                {card.value}
                <span className="ml-2 text-xs font-normal text-steel">{card.detail}</span>
              </dd>
            </div>
          </div>
        ))}
      </dl>

      <AccessMatrix rows={rows} />

      <p className="mt-4 max-w-prose text-sm text-steel">
        Você só altera o acesso de quem está abaixo de você na hierarquia, e nunca o seu próprio —
        é o que impede alguém de se promover ou de se trancar para fora por engano. Toda alteração
        exige um motivo e fica registrada na auditoria.
      </p>
    </>
  );
}
