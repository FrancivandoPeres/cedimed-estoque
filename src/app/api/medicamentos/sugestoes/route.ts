import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import { suggestMedications } from "@/modules/inventory/medication-suggestions";

/** Sugestões de produtos já cadastrados enquanto o usuário digita no cadastro. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sessão expirada." }, { status: 401 });
  if (!can(user.role, "stock:read")) return Response.json({ error: "Sem permissão." }, { status: 403 });

  const term = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
  const suggestions = await suggestMedications(term);
  return Response.json(
    { suggestions },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
