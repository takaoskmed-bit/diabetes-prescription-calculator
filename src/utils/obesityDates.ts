const day = 86_400_000;

export function obesityDates(start: string, weeks: 68 | 72) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(start) || start < "2023-01-01") return null;
  const first = Date.parse(start + "T00:00:00Z");
  if (!Number.isFinite(first) || new Date(first).toISOString().slice(0, 10) !== start) return null;

  // Count the first injection as day one. UTC keeps calendar arithmetic independent of DST.
  const after = (days: number) => new Date(first + days * day).toISOString().slice(0, 10);
  return { last: after((weeks - 1) * 7), end: after(weeks * 7 - 1) };
}
