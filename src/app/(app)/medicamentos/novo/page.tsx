import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { requirePermission } from "@/modules/auth/dal";
import { previewNextMedicationCode } from "@/modules/inventory/medication-suggestions";
import { getWarehouseMap } from "@/modules/warehouse/queries";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Cadastrar medicamento" };

export default async function RegisterMedicationPage({
  searchParams,
}: PageProps<"/medicamentos/novo">) {
  await requirePermission("stock:write");
  const [map, nextCode, { posicao, salvo }] = await Promise.all([
    getWarehouseMap(),
    previewNextMedicationCode(),
    searchParams,
  ]);

  const positionCode = typeof posicao === "string" ? posicao.toUpperCase() : undefined;
  const defaultPositionId = map?.corridors
    .flatMap((c) => c.levels.flatMap((l) => l.positions))
    .find((p) => p.code === positionCode)?.id;

  return (
    <>
      <PageHeader
        title="Cadastrar medicamento"
        description="Registre o medicamento, o lote e onde ele fica guardado."
      />
      {salvo && (
        <p
          role="status"
          className="mb-6 rounded-[var(--radius-panel)] border border-stock/30 bg-stock-soft px-4 py-3 text-sm font-semibold text-stock"
        >
          Lote salvo. Pode cadastrar o próximo: a posição já vem preenchida.
        </p>
      )}
      {/* No celular o formulário continua emoldurado; no computador ele ocupa a tela toda. */}
      <Panel className="md:border-0 md:bg-transparent">
        {map && map.corridors.length > 0 ? (
          <div className="p-5 sm:p-8 md:p-0">
            <RegisterForm
              corridors={map.corridors}
              defaultPositionId={defaultPositionId}
              nextCode={nextCode}
            />
          </div>
        ) : (
          <EmptyState title="Não há posições para guardar medicamentos">
            Rode <code>npm run db:seed</code> para criar a estrutura física do estoque.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
