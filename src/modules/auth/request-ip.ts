import { headers } from "next/headers";

/**
 * Endereço de origem informado pela Vercel; nulo quando não dá para saber.
 *
 * Mora fora das ações porque mais de uma precisa dele: o login e a
 * confirmação por senha da Gestão da T.I. contam erros na mesma trava, e
 * contar por origem só funciona se as duas lerem o endereço do mesmo jeito.
 *
 * Arquivo "use server" só pode exportar ação — por isso isto não ficou junto
 * do login, que é onde nasceu.
 */
export async function requestIp(): Promise<string | null> {
  const header = await headers();
  const forwarded = header.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || header.get("x-real-ip")?.trim();
  return ip || null;
}
