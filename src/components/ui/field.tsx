import type { ReactNode } from "react";

export const inputClasses =
  "block h-11 w-full rounded-[var(--radius-panel)] border border-line bg-surface px-3 text-ink placeholder:text-steel/70 hover:border-steel aria-[invalid=true]:border-danger";

export function Field({
  label,
  htmlFor,
  errors,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  errors?: string[];
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint && !errors?.length && <p className="mt-1 text-xs text-steel">{hint}</p>}
      {errors?.length ? (
        <p id={`${htmlFor}-erro`} className="mt-1 text-sm text-danger">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}
