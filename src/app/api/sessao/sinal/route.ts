import { db } from "@/db/client";
import { getCurrentUser } from "@/modules/auth/dal";
import { registrarSinal } from "@/modules/auth/session-store";

/**
 * A tela aberta avisa que continua ali (components/shell/guarda-de-ausencia).
 *
 * A DAL decide primeiro: se a sessão já caiu — saiu, venceu ou ficou mais de
 * cinco minutos sem aviso —, a resposta é 401 e a tela vai para o login. Só
 * sessão viva é renovada; o aviso não ressuscita quem já caiu.
 */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sessão expirada." }, { status: 401 });

  await registrarSinal(db, user.sessionId, user.id);
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
