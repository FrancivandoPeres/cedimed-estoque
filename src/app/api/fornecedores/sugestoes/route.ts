import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { suggestSuppliers } from "@/modules/suppliers/suggestions";

/** Sugestões de fornecedores já cadastrados enquanto o usuário digita a entrada. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sessão expirada." }, { status: 401 });
  if (!can(user, "stock:write")) return Response.json({ error: "Sem permissão." }, { status: 403 });

  const term = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
  const suggestions = await suggestSuppliers(term);
  return Response.json({ suggestions }, { headers: { "Cache-Control": "private, no-store" } });
}
