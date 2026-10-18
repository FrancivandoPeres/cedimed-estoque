import { Button, ButtonLink } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import {
  MOVEMENT_TYPE_LABELS,
  MOVEMENT_TYPE_OPTIONS,
} from "@/modules/inventory/movement-labels";

interface Props {
  medications: { id: string; name: string; code: string }[];
  users: { id: string; name: string; email: string }[];
  current: { medicamento: string; usuario: string; tipo: string; de: string; ate: string };
}

/**
 * Filtros em formulário GET: a consulta fica na URL, pode ser recarregada,
 * compartilhada e funciona sem JavaScript.
 */
export function MovementFiltersForm({ medications, users, current }: Props) {
  const hasFilters = Object.values(current).some(Boolean);

  return (
    <form
      action="/movimentacoes"
      className="rounded-[var(--radius-panel)] border border-line bg-surface p-4 sm:p-5"
      aria-label="Filtros"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-5">
        <div className="col-span-2 xl:col-span-1">
          <label htmlFor="f-medicamento" className="mb-1.5 block text-sm font-semibold">
            Medicamento
          </label>
          <select
            id="f-medicamento"
            name="medicamento"
            defaultValue={current.medicamento}
            className={inputClasses}
          >
            <option value="">Todos</option>
            {medications.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-de" className="mb-1.5 block text-sm font-semibold">
            Data inicial
          </label>
          <input id="f-de" name="de" type="date" defaultValue={current.de} className={inputClasses} />
        </div>

        <div>
          <label htmlFor="f-ate" className="mb-1.5 block text-sm font-semibold">
            Data final
          </label>
          <input id="f-ate" name="ate" type="date" defaultValue={current.ate} className={inputClasses} />
        </div>

        <div>
          <label htmlFor="f-usuario" className="mb-1.5 block text-sm font-semibold">
            Usuário
          </label>
          <select id="f-usuario" name="usuario" defaultValue={current.usuario} className={inputClasses}>
            <option value="">Todos</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-tipo" className="mb-1.5 block text-sm font-semibold">
            Tipo
          </label>
          <select id="f-tipo" name="tipo" defaultValue={current.tipo} className={inputClasses}>
            <option value="">Todos</option>
            {MOVEMENT_TYPE_OPTIONS.map((type) => (
              <option key={type} value={type}>
                {MOVEMENT_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="submit">Filtrar</Button>
        {hasFilters && (
          <ButtonLink href="/movimentacoes" variant="secondary">
            Limpar filtros
          </ButtonLink>
        )}
      </div>
    </form>
  );
}
