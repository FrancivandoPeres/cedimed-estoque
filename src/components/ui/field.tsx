import type { ReactNode } from "react";

const inputBase =
  "block w-full rounded-[var(--radius-panel)] border border-line bg-surface text-ink placeholder:text-steel/70 hover:border-steel aria-[invalid=true]:border-danger";

export const inputClasses = `${inputBase} h-11 px-3`;

/** Alvo maior, para telas em que se digita com o polegar. */
export const inputClassesLarge = `${inputBase} h-12 px-3.5`;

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
