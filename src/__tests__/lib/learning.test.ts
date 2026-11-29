import { describe, it, expect } from "vitest"
import { qualityFromAccuracy, scheduleReview, SRS_INITIAL, isDue } from "@/lib/learning/spaced-repetition"
import { adjustDifficulty, updateConfidence } from "@/lib/learning/difficulty"
import { computeEngagement, type Turn } from "@/lib/learning/engagement"

const NOW = new Date("2026-01-10T10:00:00Z")
const DAY = 86_400_000

describe("spaced repetition (SM-2)", () => {
  it("maps accuracy to quality", () => {
    expect(qualityFromAccuracy(5, 5)).toBe(5)
    expect(qualityFromAccuracy(4, 5)).toBe(4)
    expect(qualityFromAccuracy(3, 5)).toBe(3)
    expect(qualityFromAccuracy(0, 5)).toBe(0)
    expect(qualityFromAccuracy(0, 0)).toBe(0)
  })

  it("schedules 1 day, 6 days, then multiplies by ease", () => {
    const first = scheduleReview(SRS_INITIAL, 5, NOW)
    expect(first.intervalDays).toBe(1)
    expect(first.nextReviewAt.getTime() - NOW.getTime()).toBe(DAY)
    const second = scheduleReview(first, 5, NOW)
    expect(second.intervalDays).toBe(6)
    const third = scheduleReview(second, 5, NOW)
    expect(third.intervalDays).toBe(Math.round(6 * second.easeFactor))
  })

  it("resets on a lapse and lowers ease, never below 1.3", () => {
    const strong = { easeFactor: 2.5, intervalDays: 15, repetitions: 4 }
    const lapsed = scheduleReview(strong, 1, NOW)
    expect(lapsed.repetitions).toBe(0)
    expect(lapsed.intervalDays).toBe(1)
    expect(lapsed.easeFactor).toBeLessThan(2.5)
    let s = { ...SRS_INITIAL }
    for (let i = 0; i < 20; i++) s = scheduleReview(s, 0, NOW)
    expect(s.easeFactor).toBe(1.3)
  })

  it("isDue compares with now", () => {
    expect(isDue(new Date(NOW.getTime() - 1), NOW)).toBe(true)
    expect(isDue(new Date(NOW.getTime() + 1), NOW)).toBe(false)
    expect(isDue(null, NOW)).toBe(false)
  })
})

describe("adaptive difficulty", () => {
  it("holds with too little evidence", () => {
    expect(adjustDifficulty("medium", [{ correct: 2, total: 2 }])).toBe("medium")
  })

  it("steps up after sustained success and caps at hard", () => {
    expect(adjustDifficulty("medium", [{ correct: 5, total: 5 }])).toBe("hard")
    expect(adjustDifficulty("hard", [{ correct: 5, total: 5 }])).toBe("hard")
  })

  it("steps down when struggling and floors at easy", () => {
    expect(adjustDifficulty("medium", [{ correct: 1, total: 5 }])).toBe("easy")
    expect(adjustDifficulty("easy", [{ correct: 0, total: 5 }])).toBe("easy")
  })

  it("weights the newest attempt most", () => {
    // newest strong, older weak → weighted accuracy ≥ 0.5, so no step down
    expect(
      adjustDifficulty("medium", [
        { correct: 5, total: 5 },
        { correct: 1, total: 5 },
      ])
    ).toBe("medium")
  })

  it("blends confidence toward latest accuracy", () => {
    expect(updateConfidence(0, 1, 1)).toBeCloseTo(0.35)
    expect(updateConfidence(0.5, 0, 0)).toBe(0.5)
  })
})

describe("engagement", () => {
  const at = (s: number) => new Date(NOW.getTime() + s * 1000)
  const convo = (gaps: number[], reply = "I think it is twelve") => {
    const turns: Turn[] = []
    let t = 0
    for (const g of gaps) {
      turns.push({ role: "assistant", content: "Question?", at: at(t) })
      t += g
      turns.push({ role: "user", content: reply, at: at(t) })
      t += 5
    }
    return turns
  }

  it("is neutral before there are enough replies", () => {
    expect(computeEngagement(convo([10])).level).toBe("medium")
  })

  it("is high for quick, full replies with good accuracy", () => {
    const r = computeEngagement(convo([8, 10, 12, 9]), 0.9)
    expect(r.level).toBe("high")
    expect(r.signals).toContain("replying quickly")
  })

  it("is low for slow one-word replies with poor accuracy", () => {
    const r = computeEngagement(convo([140, 160, 150], "idk"), 0.2)
    expect(r.level).toBe("low")
    expect(r.signals).toEqual(expect.arrayContaining(["replying slowly", "very short answers"]))
  })

  it("flags slowing down", () => {
    const r = computeEngagement(convo([8, 9, 10, 70, 80, 90]))
    expect(r.signals).toContain("slowing down")
  })
})
