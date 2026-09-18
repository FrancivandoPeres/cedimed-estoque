export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Carregando…</span>
      <div className="h-10 w-56 rounded bg-floor-deep" />
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-56 rounded-[var(--radius-panel)] bg-floor-deep" />
        ))}
      </div>
    </div>
  );
}
