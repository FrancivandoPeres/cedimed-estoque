import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-[var(--radius-panel)] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<Variant, string> = {
  primary: "bg-ink text-on-ink hover:bg-ink-soft",
  secondary: "bg-surface text-ink border border-line hover:border-steel",
  ghost: "text-ink-soft hover:bg-floor-deep",
  danger: "bg-danger text-on-danger hover:bg-danger/90",
};

const sizes: Record<Size, string> = {
  /** 44px no celular, o mínimo para o dedo; 40px no computador. */
  md: "h-11 px-4 text-sm lg:h-10",
  /** Alvo maior, para ações tocadas com o polegar. */
  lg: "h-12 px-5 text-base",
};

export function buttonClasses(variant: Variant = "primary", className?: string, size: Size = "md") {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClasses(variant, className, size)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClasses(variant, className, size)} {...props} />;
}
