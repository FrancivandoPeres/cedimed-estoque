import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { getMedicationStock } from "@/modules/inventory/queries";

/** Posições que têm estoque do medicamento, para a tela de saída. */
export async function GET(_request: NextRequest, { params }: RouteContext<"/api/medicamentos/[id]/estoque">) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sessão expirada." }, { status: 401 });
  if (!can(user.role, "stock:read")) {
    return Response.json({ error: "Sem permissão." }, { status: 403 });
  }

  const { id } = await params;
  return Response.json(
    { lines: await getMedicationStock(id) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
