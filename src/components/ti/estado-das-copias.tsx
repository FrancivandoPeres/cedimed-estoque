import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber, plural } from "@/lib/format";
import { DIAS_PARADA, type EstadoDasCopias } from "@/modules/backup/estado";
import { Panel } from "@/components/ui/panel";

/**
 * O aviso de que a cópia de segurança está (ou não está) acontecendo.
 *
 * Fica aqui, na tela que a T.I. abre, e não escondido num registro que só se
 * olha quando já deu errado. A informação que importa é a idade da última
 * cópia, escrita em dias — "há 9 dias" salta aos olhos de um jeito que uma
 * data no formato 19/10/2026 não salta.
 */

function megabytes(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const TOM = {
  "em-dia": "bg-stock",
  atrasada: "bg-attention",
  parada: "bg-danger",
  "sem-copia": "bg-danger",
  "sem-armazenamento": "bg-attention",
  erro: "bg-attention",
} as const;

export function EstadoDasCopias({ estado }: { estado: EstadoDasCopias }) {
  const { situacao, ultima, dias, total, bytes } = estado;

  return (
    <Panel title="Cópia de segurança">
      <div className="px-5 py-4">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", TOM[situacao])}
          />
          <div className="min-w-0">
            {situacao === "sem-armazenamento" && (
              <>
                <p className="font-semibold text-ink">Ainda não está guardando fora do sistema</p>
                <p className="mt-1 text-sm text-steel">
                  Falta ligar o armazenamento na Vercel. Enquanto isso, a única cópia é a que
                  alguém salvar à mão com <code>npm run db:backup</code>.
                </p>
              </>
            )}

            {situacao === "sem-copia" && (
              <>
                <p className="font-semibold text-ink">Nenhuma cópia guardada ainda</p>
                <p className="mt-1 text-sm text-steel">
                  O armazenamento está ligado, mas a primeira cópia ainda não chegou. Ela é
                  gerada de madrugada.
                </p>
              </>
            )}

            {situacao === "erro" && (
              <>
                <p className="font-semibold text-ink">Não deu para conferir as cópias</p>
                <p className="mt-1 text-sm text-steel">{estado.mensagem}</p>
              </>
            )}

            {ultima && dias !== undefined && (
              <>
                <p className="font-semibold text-ink">
                  {dias === 0
                    ? "Guardada hoje"
                    : `Guardada há ${plural(dias, "dia", "dias")}`}
                </p>
                <p className="tabular mt-1 text-sm text-steel">
                  Última: {formatDateTime(ultima.criadaEm)}
                </p>

                {situacao === "parada" && (
                  <p className="mt-2 text-sm font-semibold text-danger">
                    Passou de {DIAS_PARADA} dias. Alguma coisa parou de rodar — confira o
                    agendador na Vercel antes que a cópia envelheça mais.
                  </p>
                )}
                {situacao === "atrasada" && (
                  <p className="mt-2 text-sm font-semibold text-attention-ink">
                    Está atrasada. A cópia deveria ser diária.
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {total !== undefined && total > 0 && (
          <dl className="tabular mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-line pt-3 text-sm">
            <div className="flex gap-1.5">
              <dt className="text-steel">Cópias guardadas</dt>
              <dd className="font-semibold">{formatNumber(total)}</dd>
            </div>
            {bytes !== undefined && (
              <div className="flex gap-1.5">
                <dt className="text-steel">Espaço usado</dt>
                <dd className="font-semibold">{megabytes(bytes)}</dd>
              </div>
            )}
          </dl>
        )}
      </div>
    </Panel>
  );
}
