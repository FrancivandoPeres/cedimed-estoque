import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { pedidosParaSeparar } from "@/modules/orders/queries";

/**
 * Pedidos abertos, com quanto cada um ainda espera do medicamento: a janela de
 * separação pergunta "para qual pedido?" com esta lista. Nada sai do estoque
 * sem pedido.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sessão expirada." }, { status: 401 });
  if (!can(user, "stock:move")) return Response.json({ error: "Sem permissão." }, { status: 403 });

  const medicamento = request.nextUrl.searchParams.get("medicamento");
  if (!medicamento) return Response.json({ error: "Informe o medicamento." }, { status: 400 });

  return Response.json(
    { pedidos: await pedidosParaSeparar(medicamento) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
