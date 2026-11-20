/** "2026-11-23" -> "Sun, Nov 23, 2026" (in local time, no timezone shift). */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/** Today's date as "YYYY-MM-DD" in local time. */
export function todayIso(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Split events into upcoming (soonest first) and past (most recent first). */
export function splitByDate<T extends { date: string }>(events: T[]): { upcoming: T[]; past: T[] } {
  const today = todayIso()
  const upcoming = events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))
  const past = events.filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date))
  return { upcoming, past }
}
