import type { Metadata } from "next";
import { AddCorridorDialog } from "@/components/map/add-corridor-dialog";
import { CorridorRemovedNotice } from "@/components/map/corridor-removed-notice";
import { CorridorView } from "@/components/map/corridor-view";
import { CorridorSwitcher, MapBreadcrumb } from "@/components/map/map-breadcrumb";
import { MapLegend } from "@/components/map/map-legend";
import { LevelView } from "@/components/map/level-view";
import { PositionPanel } from "@/components/map/position-panel";
import { RemoveCorridorDialog } from "@/components/map/remove-corridor-dialog";
import { WarehouseOverview } from "@/components/map/warehouse-overview";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { formatNumber } from "@/lib/format";
import { requirePermission } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { getPositionDetail } from "@/modules/inventory/queries";
import {
  motivoParaNaoRemover,
  PADRAO_DO_CORREDOR,
  proximoNumero,
} from "@/modules/warehouse/expansion";
import { mapUrl, parseMapParams } from "@/modules/warehouse/map-url";
import { getWarehouseMap } from "@/modules/warehouse/queries";
import { db } from "@/db/client";

export const metadata: Metadata = { title: "Mapa do estoque" };

export default async function MapPage({ searchParams }: PageProps<"/mapa">) {
  const user = await requirePermission("stock:read");
  const params = parseMapParams(await searchParams);
  const [map, position] = await Promise.all([
    getWarehouseMap(),
    params.positionCode ? getPositionDetail(params.positionCode) : null,
  ]);

  if (!map || map.corridors.length === 0) {
    return (
      <>
        <PageHeader title="Mapa do estoque" />
        <Panel>
          <EmptyState title="Nenhuma estrutura física cadastrada">
            Rode <code>npm run db:seed</code> para criar os corredores, andares e posições definidos
            em <code>src/modules/warehouse/warehouse-layout.ts</code>.
          </EmptyState>
        </Panel>
      </>
    );
  }

  const notFound = (title: string) => (
    <>
      <PageHeader title="Mapa do estoque" />
      <Panel className="max-w-lg">
        <EmptyState title={title}>Confira o endereço ou volte ao mapa geral.</EmptyState>
        <div className="flex justify-center pb-6">
          <ButtonLink href={mapUrl.overview()} variant="secondary">
            Voltar ao mapa geral
          </ButtonLink>
        </div>
      </Panel>
    </>
  );

  if (params.positionCode && !position) {
    return notFound(`A posição ${params.positionCode} não existe`);
  }

  // A posição define corredor e andar; sem ela, valem os parâmetros da URL.
  const corridorNumber = position?.corridor ?? params.corridor;
  const levelNumber = position?.level ?? params.level;

  // ── Nível 1: mapa geral ────────────────────────────────────────────────
  if (!corridorNumber) {
    const { stats } = map;
    // O corredor novo nasce no formato do vizinho, e só para mostrar na tela:
    // quem lê o formato de verdade, na hora de criar, é o servidor.
    const ultimo = map.corridors.at(-1);
    return (
      <>
        <PageHeader
          title="Mapa do estoque"
          description={`${map.name}: ${map.corridors.length} corredores, ${formatNumber(stats.totalPositions)} posições, ${formatNumber(stats.occupiedPositions)} ocupadas. Escolha um corredor.`}
          actions={
            can(user, "structure:extend") && (
              <AddCorridorDialog
                proximoNumero={proximoNumero(map.corridors.map((c) => c.number))}
                andares={ultimo?.levels.length ?? PADRAO_DO_CORREDOR.andares}
                posicoes={ultimo?.levels.at(-1)?.positions.length ?? PADRAO_DO_CORREDOR.posicoes}
                prefixo={map.codePrefix}
              />
            )
          }
        />
        <WarehouseOverview map={map} />
        <MapLegend className="mt-5" />
        {/* Chegou aqui vindo de uma remoção: confirma o que acabou de acontecer. */}
        {params.removedCorridor && (
          <CorridorRemovedNotice
            numero={params.removedCorridor}
            desceram={params.renumberedCount}
          />
        )}
      </>
    );
  }

  const corridor = map.corridors.find((c) => c.number === corridorNumber);
  if (!corridor) return notFound(`O corredor ${corridorNumber} não existe`);
  const corridorTitle = corridor.name ?? `Corredor ${corridor.number}`;

  // ── Nível 2: zoom no corredor ──────────────────────────────────────────
  if (!levelNumber) {
    /*
      A consulta do impedimento só roda para quem pode remover — ou seja, a
      T.I. Para todo o resto da equipe o mapa continua custando o que custava.
    */
    const impedimento = can(user, "structure:remove")
      ? await motivoParaNaoRemover(db, map.id, corridor.number)
      : null;

    return (
      <>
        <MapBreadcrumb
          crumbs={[{ label: map.name, href: mapUrl.overview() }, { label: corridorTitle }]}
        />
        <PageHeader
          title={corridorTitle}
          description={`${corridor.stats.occupiedPositions} de ${corridor.stats.totalPositions} posições ocupadas. Escolha um andar ou uma posição.`}
          actions={
            <>
              <CorridorSwitcher corridors={map.corridors} current={corridor.number} />
              {can(user, "structure:remove") && (
                <RemoveCorridorDialog
                  numero={corridor.number}
                  titulo={corridorTitle}
                  posicoes={corridor.stats.totalPositions}
                  impedimento={impedimento}
                  renumerados={map.corridors
                    .filter((c) => c.number > corridor.number)
                    .map((c) => c.number)}
                />
              )}
            </>
          }
        />
        <CorridorView
          key={corridor.id}
          corridor={corridor}
          canEditSectors={can(user, "stock:write")}
        />
        <MapLegend className="mt-5" />
      </>
    );
  }

  const level = corridor.levels.find((l) => l.number === levelNumber);
  if (!level) return notFound(`O andar ${levelNumber} não existe no ${corridorTitle.toLowerCase()}`);

  // ── Níveis 3 e 4: zoom no andar + detalhamento da posição ──────────────
  return (
    <>
      <MapBreadcrumb
        crumbs={[
          { label: map.name, href: mapUrl.overview() },
          { label: corridorTitle, href: mapUrl.corridor(corridor.number) },
          { label: `Andar ${level.number}`, href: mapUrl.level(corridor.number, level.number) },
          ...(position ? [{ label: position.code }] : []),
        ]}
      />
      <PageHeader
        title={`Andar ${level.number}, ${corridorTitle}`}
        description={`${level.stats.occupiedPositions} de ${level.stats.totalPositions} posições ocupadas.`}
        actions={<CorridorSwitcher corridors={map.corridors} current={corridor.number} />}
      />

      {params.registeredItemId && position && (
        <p
          role="status"
          className="mb-4 rounded-[var(--radius-panel)] border border-stock/30 bg-stock-soft px-4 py-3 text-sm font-semibold text-stock"
        >
          Medicamento salvo em {position.code}.
        </p>
      )}

      {/* Posições do andar em faixa; o detalhe ocupa a largura toda abaixo (no celular, acima). */}
      <div className="flex flex-col gap-6">
        <div>
          <LevelView
            key={level.id}
            level={level}
            selectedCode={position?.code}
            locate={Boolean(position)}
          />
          <MapLegend className="mt-4" />
        </div>

        {position ? (
          <PositionPanel
            key={position.id}
            detail={position}
            highlightItemId={params.registeredItemId}
            canWrite={can(user, "stock:write")}
            canDelete={can(user, "stock:delete")}
            canWithdraw={can(user, "stock:move")}
            canChangeStatus={can(user, "status:request")}
            canApproveStatus={can(user, "status:approve")}
            className="order-first lg:order-none"
          />
        ) : (
          <Panel>
            <EmptyState title="Escolha uma posição">
              Os medicamentos guardados nela aparecem aqui, em ordem alfabética.
            </EmptyState>
          </Panel>
        )}
      </div>
    </>
  );
}
