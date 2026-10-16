const integer = new Intl.NumberFormat("pt-BR");

export function formatNumber(value: number) {
  return integer.format(value);
}

/** AAAA-MM-DD → DD/MM/AAAA, sem conversão de fuso horário. */
export function formatIsoDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Fuso do galpão, fixo. As páginas são montadas no servidor, e o servidor da
 * Vercel roda em UTC: sem isto, uma entrada das 20h14 aparece como 23h14 para
 * quem está conferindo a remessa — e perto da meia-noite muda até o dia.
 */
const TIMEZONE = "America/Sao_Paulo";

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: TIMEZONE,
});

/** Dia e hora lado a lado (14/10/2026, 20:58) — quando "quando" é a pergunta. */
export function formatDateTime(date: Date) {
  return dateTime.format(date);
}

const dateOnly = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: TIMEZONE });

/** Só o dia (14/10/2026), no fuso do galpão. */
export function formatDate(date: Date) {
  return dateOnly.format(date);
}

export function formatLongToday(now: Date = new Date()) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "full", timeZone: TIMEZONE }).format(now);
}

export function plural(count: number, singular: string, pluralForm: string) {
  return `${formatNumber(count)} ${count === 1 ? singular : pluralForm}`;
}
