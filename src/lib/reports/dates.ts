const DAY_MS = 86_400_000

/** Monday 00:00 UTC of the week containing `d`. */
export function startOfWeekUTC(d: Date): Date {
  const day = d.getUTCDay() // 0 = Sunday
  const diff = (day + 6) % 7 // days since Monday
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff))
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS)
}

/** The most recent fully completed Monday–Sunday week before `now`. */
export function previousWeek(now: Date): { weekStart: Date; weekEnd: Date } {
  const thisWeek = startOfWeekUTC(now)
  return { weekStart: addDays(thisWeek, -7), weekEnd: thisWeek }
}

/** The last `count` week starts, oldest first, ending with the current week. */
export function recentWeekStarts(now: Date, count: number): Date[] {
  const current = startOfWeekUTC(now)
  return Array.from({ length: count }, (_, i) => addDays(current, -7 * (count - 1 - i)))
}

export function formatWeekLabel(weekStart: Date): string {
  return weekStart.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
}
