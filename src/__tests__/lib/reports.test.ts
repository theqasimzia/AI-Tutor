import { describe, it, expect, afterEach, vi } from "vitest"
import { startOfWeekUTC, previousWeek, recentWeekStarts, addDays } from "@/lib/reports/dates"
import { templateNarrative, hasActivity, type WeeklyStats } from "@/lib/reports/weekly"
import { isAuthorizedCron } from "@/lib/cron/auth"

vi.mock("@/lib/prisma", () => ({ default: {} }))

const iso = (d: Date) => d.toISOString().slice(0, 10)

describe("week helpers (UTC, Monday start)", () => {
  it("finds Monday for any day of the week", () => {
    expect(iso(startOfWeekUTC(new Date("2026-11-25T15:00:00Z")))).toBe("2026-11-23") // Wed
    expect(iso(startOfWeekUTC(new Date("2026-11-23T00:00:00Z")))).toBe("2026-11-23") // Mon
    expect(iso(startOfWeekUTC(new Date("2026-11-29T23:59:00Z")))).toBe("2026-11-23") // Sun
  })

  it("previousWeek is the last full Mon–Mon range", () => {
    const { weekStart, weekEnd } = previousWeek(new Date("2026-11-30T07:00:00Z"))
    expect(iso(weekStart)).toBe("2026-11-23")
    expect(iso(weekEnd)).toBe("2026-11-30")
  })

  it("recentWeekStarts ends with the current week, oldest first", () => {
    const weeks = recentWeekStarts(new Date("2026-11-25T00:00:00Z"), 3)
    expect(weeks.map(iso)).toEqual(["2026-11-09", "2026-11-16", "2026-11-23"])
    expect(iso(addDays(weeks[2], 7))).toBe("2026-11-30")
  })
})

const stats = (over: Partial<WeeklyStats> = {}): WeeklyStats => ({
  sessions: 0,
  minutes: 0,
  lessonsCompleted: 0,
  xpGained: 0,
  graded: { correct: 0, total: 0 },
  accuracy: null,
  topics: [],
  strengths: [],
  needsWork: [],
  avgEngagement: null,
  bloomLevels: [],
  newInterests: [],
  reviewsDue: 0,
  ...over,
})

describe("weekly report content", () => {
  it("detects activity", () => {
    expect(hasActivity(stats())).toBe(false)
    expect(hasActivity(stats({ sessions: 1 }))).toBe(true)
    expect(hasActivity(stats({ graded: { correct: 1, total: 2 } }))).toBe(true)
  })

  it("template narrative uses only the real numbers", () => {
    const text = templateNarrative(
      "Ava",
      stats({
        sessions: 1,
        minutes: 25,
        lessonsCompleted: 1,
        graded: { correct: 8, total: 10 },
        accuracy: 0.8,
        strengths: ["Fractions"],
        needsWork: ["Decimals"],
        reviewsDue: 2,
      })
    )
    expect(text).toContain("1 tutoring session this week (about 25 minutes)")
    expect(text).toContain("8 of 10 practice questions correctly (80%)")
    expect(text).toContain("Going well: Fractions.")
    expect(text).toContain("Worth more practice: Decimals.")
    expect(text).toContain("2 topics are due")
  })
})

describe("cron auth", () => {
  const original = process.env.CRON_SECRET
  afterEach(() => {
    process.env.CRON_SECRET = original
  })
  const req = (auth?: string) => new Request("http://x/api/cron", { headers: auth ? { authorization: auth } : {} })

  it("refuses everything when no secret is configured", () => {
    delete process.env.CRON_SECRET
    expect(isAuthorizedCron(req("Bearer "))).toBe(false)
    expect(isAuthorizedCron(req())).toBe(false)
  })

  it("accepts only the exact bearer token", () => {
    process.env.CRON_SECRET = "s3cret"
    expect(isAuthorizedCron(req("Bearer s3cret"))).toBe(true)
    expect(isAuthorizedCron(req("Bearer s3cre"))).toBe(false)
    expect(isAuthorizedCron(req("s3cret"))).toBe(false)
  })
})
