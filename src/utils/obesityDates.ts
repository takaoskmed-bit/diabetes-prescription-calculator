const day = 86_400_000;

export function parseStart(start: string) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(start) || start < "2023-01-01") return null;
  const first = new Date(start + "T00:00:00Z");
  return Number.isFinite(first.getTime()) && first.toISOString().slice(0, 10) === start ? first : null;
}

export function obesityDates(start: string, weeks: 52 | 68 | 72) {
  const first = parseStart(start);
  if (!first) return null;
  // Day one is the first injection. UTC keeps calendar arithmetic independent of DST.
  const after = (days: number) => new Date(first.getTime() + days * day).toISOString().slice(0, 10);
  return { last: after((weeks - 1) * 7), end: after(weeks * 7 - 1) };
}

export function reviewDates(start: string, indication: "OSAS" | "MASH") {
  const first = parseStart(start);
  if (!first) return null;
  // Use calendar months, clamping to the last day of short months.
  const month = (n: number) => {
    const d = new Date(first.getTime());
    d.setUTCMonth(d.getUTCMonth() + n + 1, 0);
    d.setUTCDate(Math.min(first.getUTCDate(), d.getUTCDate()));
    return d.toISOString().slice(0, 10);
  };
  const early = { from: month(3), to: month(4) };
  return indication === "MASH"
    ? { early, liver: month(12) }
    : { early, psg: { from: month(6), to: month(7) } };
}
