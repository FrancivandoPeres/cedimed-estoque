import type { Metadata } from "next";
import { AccessMatrix, type MatrixRow } from "@/components/access/access-matrix";
import { NAV_ITEMS } from "@/components/shell/navigation";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { plural } from "@/lib/format";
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

      <AccessMatrix rows={rows} />

      <p className="mt-4 max-w-prose text-sm text-steel">
        Você só altera o acesso de quem está abaixo de você na hierarquia, e nunca o seu próprio —
        é o que impede alguém de se promover ou de se trancar para fora por engano. Toda alteração
        exige um motivo e fica registrada na auditoria.
      </p>
    </>
  );
}
