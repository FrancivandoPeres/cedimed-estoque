import Link from "next/link";
import { NavIcon } from "@/components/shell/nav-icon";
import { NAV_ITEMS } from "@/components/shell/navigation";
import { CAMADA } from "@/components/ui/camadas";
import { ROLE_ONLY_PERMISSIONS } from "@/modules/access/rules";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import type { ManagedUser } from "@/modules/access/queries";
import { ROLE_LABELS, ROLE_SHORT_LABELS } from "@/modules/auth/permissions";

/**
 * Quem alcança qual tela, tudo de uma vez.
 *
 * As colunas saem de NAV_ITEMS, a mesma lista que desenha o menu: tela nova
 * entra aqui sozinha, e nunca existe uma tela no sistema que a matriz esqueça
 * de mostrar. Cada célula responde a pergunta que a empresa faz na prática —
 * "o fulano consegue abrir Movimentações?" — em vez de obrigar quem decide a
 * traduzir nomes de capacidade na cabeça.
 *
 * Fora as telas de capacidade de papel: o Livro-razão não é um acesso que se
 * entrega, e mostrá-lo numa matriz de conceder e retirar diria o contrário.
 * Quem lê o livro-razão é quem tem o papel — ver ROLE_ONLY_PERMISSIONS.
 */

export interface MatrixRow extends ManagedUser {
  /** Esta pessoa pode ser editada por quem está olhando? */
  editable: boolean;
  /** É a própria pessoa que está olhando? */
  self: boolean;
}

const SCREENS = NAV_ITEMS.filter((item) => !ROLE_ONLY_PERMISSIONS.includes(item.permission));

export function AccessMatrix({ rows }: { rows: MatrixRow[] }) {
  return (
    <>
      {/* ── Telas largas: a matriz ──────────────────────────────────────── */}
      <div className="hidden overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">
              Quais telas do sistema cada pessoa pode abrir
            </caption>

            {/* O cabeçalho gruda no topo: com a equipe inteira na tela, a
                pessoa continua sabendo de que coluna é o visto que está lendo.
                Flutua sobre a tabela, nunca sobre o menu — ver CAMADA. */}
            <thead className={cn("sticky top-0", CAMADA.conteudoFlutuante)}>
              <tr className="border-b border-line">
                <th
                  scope="col"
                  className={cn(
                    "sticky left-0 min-w-56 bg-floor px-4 py-3 text-left font-semibold text-ink",
                    CAMADA.conteudoFlutuante,
                  )}
                >
                  Pessoa
                </th>
                {SCREENS.map((screen) => (
                  <th
                    key={screen.href}
                    scope="col"
                    title={screen.label}
                    className="bg-floor px-2 py-3 align-bottom font-semibold text-ink-soft"
                  >
                    <span className="flex flex-col items-center gap-1.5">
                      <NavIcon name={screen.icon} className="size-4 text-steel" />
                      <span className="block max-w-20 text-center text-xs leading-tight">
                        {screen.label}
                      </span>
                    </span>
                  </th>
                ))}
                <th scope="col" className="bg-floor px-4 py-3 text-right font-semibold text-ink">
                  Acesso
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-line">
              {rows.map((person) => (
                <tr key={person.id} className={cn("group", !person.active && "opacity-60")}>
                  <th
                    scope="row"
                    className={cn(
                      "sticky left-0 bg-surface px-4 py-3 text-left font-normal group-hover:bg-signal-soft/20",
                      CAMADA.conteudo,
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Avatar name={person.name} muted={!person.active} />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-ink">{person.name}</span>
                          {person.self && <span className="text-xs text-steel">(você)</span>}
                          {!person.active && (
                            <span className="rounded-full bg-danger-soft px-1.5 py-0.5 text-[0.7rem] font-semibold text-danger">
                              desativado
                            </span>
                          )}
                        </span>
                        <span className="block text-xs text-steel">
                          {ROLE_SHORT_LABELS[person.role]}
                          {person.overrideCount > 0 && (
                            <span className="text-attention-ink">
                              {" "}
                              · {person.overrideCount} ajuste
                              {person.overrideCount > 1 ? "s" : ""}
                            </span>
                          )}
                        </span>
                      </span>
                    </span>
                  </th>

                  {SCREENS.map((screen) => {
                    const allowed = person.permissions.includes(screen.permission);
                    const adjusted = person.overrides.some(
                      (o) => o.permission === screen.permission,
                    );
                    return (
                      <td
                        key={screen.href}
                        className="px-2 py-3 text-center group-hover:bg-signal-soft/20"
                      >
                        <Cell
                          allowed={allowed}
                          adjusted={adjusted}
                          label={`${person.name}: ${screen.label} ${allowed ? "permitido" : "bloqueado"}${adjusted ? ", por ajuste individual" : ""}`}
                        />
                      </td>
                    );
                  })}

                  <td className="whitespace-nowrap px-4 py-3 text-right group-hover:bg-signal-soft/20">
                    <ManageLink person={person} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Legend />
      </div>

      {/* ── Celular: um cartão por pessoa, sem rolagem lateral ──────────── */}
      <ul className="space-y-3 md:hidden">
        {rows.map((person) => {
          const allowed = SCREENS.filter((s) => person.permissions.includes(s.permission));
          const blocked = SCREENS.filter((s) => !person.permissions.includes(s.permission));
          return (
            <li
              key={person.id}
              className={cn(
                "rounded-[var(--radius-panel)] border border-line bg-surface p-4",
                !person.active && "opacity-60",
              )}
            >
              <div className="flex items-center gap-3">
                <Avatar name={person.name} muted={!person.active} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-ink">{person.name}</span>
                    {person.self && <span className="text-xs text-steel">(você)</span>}
                    {!person.active && (
                      <span className="rounded-full bg-danger-soft px-1.5 py-0.5 text-[0.7rem] font-semibold text-danger">
                        desativado
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-steel">
                    {ROLE_SHORT_LABELS[person.role]} · {allowed.length} de {SCREENS.length} telas
                  </p>
                </div>
                <ManageLink person={person} />
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {allowed.map((screen) => (
                  <span
                    key={screen.href}
                    className="inline-flex items-center gap-1 rounded-full bg-stock-soft px-2 py-0.5 text-xs font-semibold text-stock"
                  >
                    <Check className="size-3" />
                    {screen.label}
                  </span>
                ))}
                {blocked.map((screen) => (
                  <span
                    key={screen.href}
                    className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs text-steel"
                  >
                    <Blocked className="size-3" />
                    {screen.label}
                  </span>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/**
 * Permitido é um visto cheio; bloqueado é um traço apagado. A diferença está na
 * forma, e não só na cor — quem não distingue verde de vermelho lê igual.
 */
function Cell({
  allowed,
  adjusted,
  label,
}: {
  allowed: boolean;
  adjusted: boolean;
  label: string;
}) {
  return (
    <span className="relative inline-flex">
      <span
        title={label}
        className={cn(
          "inline-flex size-7 items-center justify-center rounded-full",
          allowed ? "bg-stock-soft text-stock" : "bg-floor-deep text-steel/50",
        )}
      >
        {allowed ? <Check className="size-4" /> : <Blocked className="size-4" />}
      </span>
      {adjusted && (
        <span
          aria-hidden="true"
          title="Ajuste individual: destoa do que o perfil dá"
          className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-surface bg-attention"
        />
      )}
      <span className="sr-only">{label}</span>
    </span>
  );
}

function ManageLink({ person }: { person: MatrixRow }) {
  if (person.editable) {
    return (
      <Link
        href={`/usuarios/${person.id}`}
        className="text-sm font-semibold text-ink underline-offset-4 hover:underline"
      >
        Gerenciar
        <span className="sr-only"> o acesso de {person.name}</span>
      </Link>
    );
  }

  return (
    <span
      title={
        person.self
          ? "Ninguém altera o próprio acesso."
          : `${ROLE_LABELS[person.role]} está no seu nível ou acima na hierarquia.`
      }
      className="inline-flex items-center gap-1.5 text-sm text-steel/70"
    >
      <Lock className="size-3.5" />
      {person.self ? "Você" : "Fora do alcance"}
    </span>
  );
}

function Legend() {
  return (
    <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line bg-floor/40 px-4 py-2.5 text-xs text-steel">
      <div className="flex items-center gap-1.5">
        <dt className="inline-flex size-5 items-center justify-center rounded-full bg-stock-soft text-stock">
          <Check className="size-3" />
        </dt>
        <dd>abre a tela</dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt className="inline-flex size-5 items-center justify-center rounded-full bg-floor-deep text-steel/50">
          <Blocked className="size-3" />
        </dt>
        <dd>não abre</dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt aria-hidden="true" className="size-2.5 rounded-full bg-attention" />
        <dd>ajuste individual, fora do que o perfil dá</dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt className="text-steel/70">
          <Lock className="size-3.5" />
        </dt>
        <dd>fora do seu alcance — você mesmo ou alguém do seu nível para cima</dd>
      </div>
    </dl>
  );
}

function Check({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="m5 12.5 4.5 4.5L19 7" />
    </svg>
  );
}

function Blocked({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M6 12h12" />
    </svg>
  );
}

function Lock({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
