import type { NextRequest } from "next/server";
import { db } from "@/db/client";
import { getCurrentUser } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { disponibilidadeParaPedido } from "@/modules/orders/orders";

/**
 * Quanto de um medicamento ainda pode entrar num pedido — para a tela avisar
 * antes de a pessoa tentar. Quem barra de verdade é o servidor, ao salvar.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sessão expirada." }, { status: 401 });
  if (!can(user, "stock:read")) return Response.json({ error: "Sem permissão." }, { status: 403 });

  const medicamento = request.nextUrl.searchParams.get("medicamento");
  const pedido = request.nextUrl.searchParams.get("pedido") ?? undefined;
  if (!medicamento) return Response.json({ error: "Informe o medicamento." }, { status: 400 });

  return Response.json(await disponibilidadeParaPedido(db, medicamento, { exceto: pedido }), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
