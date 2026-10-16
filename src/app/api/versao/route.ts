import { currentVersion } from "@/lib/version";

/**
 * Qual versão está publicada agora. O sistema aberto no navegador compara com
 * a que ele carregou e, se mudou, avisa que a T.I. publicou um ajuste.
 *
 * Aberta de propósito, com exceção escrita no proxy: saber o número da versão
 * não revela nada, e a verificação precisa continuar funcionando mesmo com a
 * sessão vencida — é justamente quando a aba está aberta há muito tempo.
 */
export function GET() {
  return Response.json(
    { versao: currentVersion() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
