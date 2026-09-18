import "server-only";
import { and, asc, desc, eq, gt, inArray, like, or, sql } from "drizzle-orm";
import { INVENTORY_RULES } from "@/config/inventory";
import { db } from "@/db/client";
import { batches, medications, positions, stockItems } from "@/db/schema";
import { medicationSearchName, nextMedicationCode } from "./medication-name";

/** Produto já cadastrado, com o que ajuda a registrar uma nova remessa dele. */
export interface MedicationSuggestion {
  id: string;
  code: string;
  name: string;
  /** false = produto sem estoque no momento (volta a ficar ativo na próxima entrada). */
  active: boolean;
  units: number;
  /** Onde o produto está guardado hoje (com o setor da prateleira, quando houver). */
  positions: { id: string; code: string; sector: string | null }[];
  /** Lotes já conhecidos, para completar a validade automaticamente. */
  lots: { batchNumber: string; expiryDate: string }[];
}

const MAX_SUGGESTIONS = 8;
const MAX_LOTS = 10;

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Busca produtos pelo nome (sem acento/caixa) ou pelo código. */
export async function suggestMedications(term: string): Promise<MedicationSuggestion[]> {
  const key = medicationSearchName(term);
  if (!key) return [];
  const keyPattern = `%${escapeLike(key)}%`;
  const codePattern = `%${escapeLike(term.trim().toUpperCase())}%`;

  const products = await db
    .select({
      id: medications.id,
      code: medications.code,
      name: medications.name,
      active: medications.active,
    })
    .from(medications)
    .where(
      or(
        sql`${medications.searchName} like ${keyPattern} escape '\\'`,
        sql`${medications.code} like ${codePattern} escape '\\'`,
      ),
    )
    .orderBy(
      // Quem começa com o que foi digitado aparece primeiro.
      sql`case when ${medications.searchName} like ${`${escapeLike(key)}%`} escape '\\' then 0 else 1 end`,
      desc(medications.active),
      asc(sql`${medications.name} collate nocase`),
    )
    .limit(MAX_SUGGESTIONS);

  if (products.length === 0) return [];
  const ids = products.map((p) => p.id);

  const [stocked, lots] = await Promise.all([
    db
      .select({
        medicationId: batches.medicationId,
        positionId: positions.id,
        positionCode: positions.code,
        positionSector: positions.sector,
        quantity: stockItems.quantity,
      })
      .from(stockItems)
      .innerJoin(batches, eq(batches.id, stockItems.batchId))
      .innerJoin(positions, eq(positions.id, stockItems.positionId))
      .where(and(inArray(batches.medicationId, ids), gt(stockItems.quantity, 0)))
      .orderBy(asc(positions.code)),
    db
      .select({
        medicationId: batches.medicationId,
        batchNumber: batches.batchNumber,
        expiryDate: batches.expiryDate,
      })
      .from(batches)
      .where(inArray(batches.medicationId, ids))
      .orderBy(desc(batches.createdAt)),
  ]);

  return products.map((product) => {
    const mine = stocked.filter((row) => row.medicationId === product.id);
    const uniquePositions = new Map(
      mine.map((row) => [row.positionId, { code: row.positionCode, sector: row.positionSector }]),
    );
    return {
      ...product,
      units: mine.reduce((sum, row) => sum + row.quantity, 0),
      positions: [...uniquePositions].map(([id, position]) => ({ id, ...position })),
      lots: lots
        .filter((lot) => lot.medicationId === product.id)
        .slice(0, MAX_LOTS)
        .map(({ batchNumber, expiryDate }) => ({ batchNumber, expiryDate })),
    };
  });
}

/** Código que um produto novo receberia agora (o definitivo é gerado ao salvar). */
export async function previewNextMedicationCode(): Promise<string> {
  const rows = await db
    .select({ code: medications.code })
    .from(medications)
    .where(like(medications.code, `${INVENTORY_RULES.medicationCode.prefix}%`));
  return nextMedicationCode(rows.map((row) => row.code));
}
