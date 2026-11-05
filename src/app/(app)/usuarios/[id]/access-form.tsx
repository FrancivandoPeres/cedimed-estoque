"use client";

import { vibrarQueSalvou } from "@/components/shell/salvo";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import type { UserRole } from "@/db/schema";
import { cn } from "@/lib/cn";
import { type AccessActionState, saveUserAccessAction } from "@/modules/access/actions";
import { SITUACAO_DO_ACESSO } from "@/modules/access/ancoras";
import { PERMISSION_GROUPS, permissionLabel } from "@/modules/access/labels";
import {
  hasCriticalChange,
  planAccessChange,
  REASON_MAX,
  type TargetUser,
} from "@/modules/access/rules";
import type { Permission } from "@/modules/auth/permissions";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_PERMISSIONS } from "@/modules/auth/permissions";

/**
 * Edição do acesso de uma pessoa.
 *
 * O que muda e o botão de salvar ficam em uma coluna que acompanha a rolagem:
 * quem concede vê a consequência da caixa que acabou de marcar sem precisar
 * descer a página e voltar.
 *
 * A tela usa as mesmas funções puras do servidor (`planAccessChange`,
 * `hasCriticalChange`), então o que ela chama de "crítico" é exatamente o que o
 * servidor vai exigir confirmar. Nada aqui autoriza: se alguém destravar uma
 * caixa no navegador, a ação do servidor recusa pelo teto de permissão.
 */
export function AccessForm({
  target,
  identity,
  assignableRoles,
  grantablePermissions,
}: {
  target: TargetUser & { active: boolean };
  identity: { createdAt: string; lastLogin: string; overrideCount: number };
  assignableRoles: UserRole[];
  grantablePermissions: Permission[];
}) {
  const [state, action, pending] = useActionState<AccessActionState, FormData>(
    async (anterior, dados) => {
      const resultado = await saveUserAccessAction(anterior, dados);
      if (resultado?.message) vibrarQueSalvou();
      return resultado;
    },
    undefined,
  );

  const [role, setRole] = useState<UserRole>(target.role);
  const [active, setActive] = useState(target.active);
  const [permissions, setPermissions] = useState<Permission[]>([...target.permissions]);

  const changes = planAccessChange(target, { role, permissions, active, reason: "" });
  const critical = hasCriticalChange(changes);
  const drifted = PERMISSION_GROUPS.flatMap((g) => g.permissions).some(
    (info) => permissions.includes(info.permission) !== ROLE_PERMISSIONS[role].includes(info.permission),
  );

  function toggle(permission: Permission, checked: boolean) {
    setPermissions((current) =>
      checked ? [...current, permission] : current.filter((p) => p !== permission),
    );
  }

  /** Volta o conjunto para o que o perfil escolhido dá, apagando os ajustes. */
  function resetToRole(nextRole: UserRole) {
    setRole(nextRole);
    setPermissions([...ROLE_PERMISSIONS[nextRole]]);
  }

  if (state?.message) {
    return (
      <div className="rounded-[var(--radius-panel)] border border-stock/30 bg-stock-soft px-5 py-5">
        <p className="font-signage text-lg font-bold text-stock">{state.message}</p>
        <p className="mt-1 text-sm text-ink-soft">
          O novo acesso já vale: {target.name} verá a mudança na próxima tela que abrir.
        </p>
        <div className="mt-4 flex flex-wrap gap-4">
          <Link href="/usuarios" className="text-sm font-semibold text-ink underline underline-offset-4">
            Voltar para a matriz
          </Link>
          <Link
            href={`/usuarios/auditoria?usuario=${target.id}`}
            className="text-sm font-semibold text-ink underline underline-offset-4"
          >
            Ver o registro na auditoria
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form action={action}>
      <input type="hidden" name="targetUserId" value={target.id} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        {/* ── Coluna das escolhas ──────────────────────────────────────── */}
        <div className="space-y-6">
          <Card
            title="Perfil"
            hint="O perfil dá a base. Trocar recarrega as capacidades padrão dele."
          >
            {assignableRoles.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-steel">
                Você não pode atribuir nenhum perfil: todos estão no seu nível ou acima.
              </p>
            ) : (
              <div className="grid gap-2 px-5 pb-5 sm:grid-cols-2">
                {assignableRoles.map((option) => (
                  <label
                    key={option}
                    className={cn(
                      "flex cursor-pointer gap-2.5 rounded-[var(--radius-panel)] border p-3 transition-colors",
                      role === option
                        ? "border-ink bg-signal-soft/30"
                        : "border-line hover:border-steel",
                    )}
                  >
                    <input
                      type="radio"
                      name="role"
                      value={option}
                      checked={role === option}
                      onChange={() => resetToRole(option)}
                      className="mt-0.5 size-4 shrink-0 accent-[var(--color-ink)]"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">
                        {ROLE_LABELS[option]}
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-steel">
                        {ROLE_DESCRIPTIONS[option]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </Card>

          <Card
            title="Permissões"
            hint="O que destoa do perfil vira um ajuste individual desta pessoa."
            action={
              drifted && (
                <button
                  type="button"
                  onClick={() => setPermissions([...ROLE_PERMISSIONS[role]])}
                  className="text-sm font-semibold text-ink underline-offset-4 hover:underline"
                >
                  Voltar ao padrão do perfil
                </button>
              )
            }
          >
            <div>
              {PERMISSION_GROUPS.map((group) => (
                /**
                 * O nome do módulo é uma faixa própria, e não um rótulo solto
                 * encostado na linha: separa os grupos de longe e dá ao olho
                 * onde descansar entre um bloco de chaves e o seguinte.
                 *
                 * O `legend` fica só para quem usa leitor de tela — ele é quem
                 * amarra as chaves ao grupo —, e a faixa visível carrega o
                 * mesmo texto com o espaçamento que a tela precisa.
                 */
                <fieldset key={group.module} className="border-t border-line">
                  <legend className="sr-only">{group.module}</legend>

                  <p
                    aria-hidden="true"
                    className="bg-floor/50 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.08em] text-steel"
                  >
                    {group.module}
                  </p>

                  <div className="space-y-1.5 px-5 py-4">
                    {group.permissions.map((info) => {
                      const checked = permissions.includes(info.permission);
                      const allowed = grantablePermissions.includes(info.permission);
                      const override = checked !== ROLE_PERMISSIONS[role].includes(info.permission);

                      return (
                        <label
                          key={info.permission}
                          title={`Destrava: ${info.where}`}
                          className={cn(
                            "flex gap-3 rounded-[var(--radius-panel)] px-3 py-2.5 transition-colors",
                            allowed ? "cursor-pointer hover:bg-floor/60" : "opacity-55",
                            checked && "bg-stock-soft/25",
                          )}
                        >
                          <input
                            type="checkbox"
                            name="permissions"
                            value={info.permission}
                            checked={checked}
                            disabled={!allowed}
                            onChange={(event) => toggle(info.permission, event.target.checked)}
                            className="peer sr-only"
                          />
                          {/* Chave liga/desliga: a posição diz o estado, não só a cor. */}
                          <span
                            aria-hidden="true"
                            className={cn(
                              "relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-floor-deep transition-colors",
                              "peer-checked:bg-stock",
                              "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink",
                              "peer-checked:[&>span]:translate-x-4",
                            )}
                          >
                            <span className="absolute left-0.5 top-0.5 block size-4 rounded-full bg-surface shadow transition-transform" />
                          </span>

                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-sm font-semibold text-ink">{info.label}</span>
                              {override && (
                                <span className="rounded-full bg-signal-soft px-1.5 py-0.5 text-[0.7rem] font-semibold text-attention-ink">
                                  ajuste
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block text-xs leading-snug text-steel">
                              {info.description}
                            </span>
                            {!allowed && (
                              <span className="mt-1 block text-xs font-semibold text-danger">
                                Você não tem esta capacidade, então não pode mexer nela.
                              </span>
                            )}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
            </div>
          </Card>

          {/*
            A âncora é o que a tela de Logins usa para trazer alguém direto
            até aqui. Sem ela, quem vem tirar o acesso de quem saiu da empresa
            cai no topo de uma página de permissões e precisa rolar tudo.
          */}
          <Card id={SITUACAO_DO_ACESSO} title="Situação do acesso">
            <label className="flex cursor-pointer items-start gap-3 px-5 pb-5">
              <input
                type="checkbox"
                name="active"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  "relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-floor-deep transition-colors",
                  "peer-checked:bg-stock",
                  "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink",
                  "peer-checked:[&>span]:translate-x-4",
                )}
              >
                <span className="absolute left-0.5 top-0.5 block size-4 rounded-full bg-surface shadow transition-transform" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-ink">
                  {active ? "Acesso ativo" : "Acesso desativado"}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-steel">
                  Desligar tira o acesso na mesma hora: a sessão aberta para de valer na próxima
                  tela que a pessoa abrir, e o login deixa de funcionar. Nada é apagado.
                </span>
              </span>
            </label>
          </Card>
        </div>

        {/* ── Coluna que acompanha a rolagem ───────────────────────────── */}
        <aside className="space-y-4 lg:sticky lg:top-6">
          <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-4">
            <div className="flex items-center gap-3">
              <Avatar name={target.name} muted={!active} />
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{target.name}</p>
                <p className="truncate text-xs text-steel">{target.email}</p>
              </div>
            </div>
            <dl className="mt-3 space-y-1 border-t border-line pt-3 text-xs">
              <Row label="Perfil hoje" value={ROLE_LABELS[target.role]} />
              <Row label="Cadastrado em" value={identity.createdAt} />
              <Row label="Último acesso" value={identity.lastLogin} />
              <Row
                label="Ajustes individuais"
                value={String(identity.overrideCount)}
                tone={identity.overrideCount > 0 ? "text-attention-ink" : undefined}
              />
            </dl>
          </div>

          <div
            className={cn(
              "rounded-[var(--radius-panel)] border p-4",
              critical ? "border-danger/40 bg-danger-soft/25" : "border-line bg-surface",
            )}
          >
            <h2 className="flex items-center gap-2 font-signage font-semibold">
              O que vai mudar
              {changes.length > 0 && (
                <span
                  className={cn(
                    "tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold",
                    critical ? "bg-danger text-on-danger" : "bg-signal text-on-signal",
                  )}
                >
                  {changes.length}
                </span>
              )}
            </h2>

            {changes.length === 0 ? (
              <p className="mt-1 text-xs text-steel">
                Nada mudou ainda. Ajuste o perfil ou as chaves ao lado.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2 text-xs">
                {changes.map((change) => (
                  <li key={`${change.action}-${change.permission ?? ""}`} className="flex gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1 size-1.5 shrink-0 rounded-full",
                        change.critical ? "bg-danger" : "bg-attention",
                      )}
                    />
                    <span className="min-w-0">
                      <span className="font-semibold text-ink">{describe(change)}</span>
                      {change.critical && (
                        <span className="ml-1.5 font-semibold text-danger">crítica</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="reason" className="mb-1 block text-xs font-semibold text-ink">
                  Motivo da alteração
                </label>
                <input
                  id="reason"
                  name="reason"
                  type="text"
                  required
                  maxLength={REASON_MAX}
                  placeholder="Ex.: pedido da coordenação"
                  className={cn(inputClasses, "h-10 text-sm")}
                />
                <p className="mt-1 text-[0.7rem] leading-snug text-steel">
                  Fica na auditoria com o seu nome e a data.
                </p>
              </div>

              {critical && (
                <div>
                  <label
                    htmlFor="confirmation"
                    className="mb-1 block text-xs font-semibold text-danger"
                  >
                    Confirme digitando o e-mail
                  </label>
                  <input
                    id="confirmation"
                    name="confirmation"
                    type="text"
                    autoComplete="off"
                    placeholder={target.email}
                    className={cn(inputClasses, "h-10 text-sm")}
                  />
                  <p className="mt-1 text-[0.7rem] leading-snug text-steel">
                    O servidor confere antes de gravar.
                  </p>
                </div>
              )}
            </div>

            {state?.error && (
              <p
                role="alert"
                className="mt-3 rounded-[var(--radius-panel)] border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-semibold text-danger"
              >
                {state.error}
              </p>
            )}

            <div className="mt-4 flex items-center gap-3">
              <Button type="submit" disabled={pending || changes.length === 0} className="flex-1">
                {pending ? "Salvando…" : "Salvar acesso"}
              </Button>
              <Link
                href="/usuarios"
                className="text-sm font-semibold text-steel underline-offset-4 hover:text-ink hover:underline"
              >
                Cancelar
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </form>
  );
}

/**
 * O resumo de `rules.ts` fala em código ("Conceder stock:write"), porque é o
 * que a auditoria grava. Na tela, quem concede lê o nome da capacidade.
 */
function describe(change: { summary: string; permission: string | null; action: string }) {
  if (!change.permission) return change.summary;
  return `${change.action === "PERMISSION_GRANTED" ? "Conceder" : "Retirar"} ${permissionLabel(change.permission)}`;
}

function Card({
  id,
  title,
  hint,
  action,
  children,
}: {
  /** Âncora, para quem chega de outra tela cair direto neste bloco. */
  id?: string;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface scroll-mt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-4 pt-4">
        <div>
          <h2 className="font-signage text-lg font-semibold">{title}</h2>
          {hint && <p className="mt-0.5 text-xs text-steel">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-steel">{label}</dt>
      <dd className={cn("truncate font-semibold text-ink", tone)}>{value}</dd>
    </div>
  );
}
