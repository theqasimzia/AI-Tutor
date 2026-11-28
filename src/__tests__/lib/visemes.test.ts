import { describe, it, expect } from "vitest"
import { MOUTH_REST, mouthAt, toSpeakableText, visemeShape } from "@/lib/voice/visemes"

describe("visemeShape", () => {
  it("returns rest for silence and unknown ids", () => {
    expect(visemeShape(0)).toEqual(MOUTH_REST)
    expect(visemeShape(99)).toEqual(MOUTH_REST)
  })

  it("opens wide for ɑ and closes for p/b/m", () => {
    expect(visemeShape(2).open).toBeGreaterThan(0.8)
    expect(visemeShape(21).open).toBe(0)
  })

  it("keeps every axis in 0..1", () => {
    for (let id = 0; id <= 21; id++) {
      const s = visemeShape(id)
      for (const v of [s.open, s.wide, s.round]) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(1)
      }
    }
  })
})

describe("mouthAt", () => {
  const timeline = [
    { t: 0, id: 0 },
    { t: 100, id: 2 },
    { t: 300, id: 7 },
    { t: 500, id: 0 },
  ]

  it("is at rest with no visemes or before the first event", () => {
    expect(mouthAt([], 50)).toEqual(MOUTH_REST)
    expect(mouthAt([{ t: 100, id: 2 }], 50)).toEqual(MOUTH_REST)
  })

  it("holds the active viseme away from boundaries", () => {
    expect(mouthAt(timeline, 150)).toEqual(visemeShape(2))
  })

  it("blends toward the next viseme near a boundary", () => {
    const m = mouthAt(timeline, 270, 60) // 30ms before ɑ → w/u: halfway
    expect(m.open).toBeCloseTo((visemeShape(2).open + visemeShape(7).open) / 2)
    expect(m.round).toBeCloseTo((visemeShape(2).round + visemeShape(7).round) / 2)
  })

  it("holds the final viseme after the timeline ends", () => {
    expect(mouthAt(timeline, 10_000)).toEqual(MOUTH_REST)
  })
})

describe("toSpeakableText", () => {
  it("strips markdown, links and emoji", () => {
    expect(toSpeakableText("**Great** job! 🎉 See [this](https://x.y) `3 + 4`")).toBe(
      "Great job! See this 3 + 4"
    )
  })

  it("drops code blocks", () => {
    expect(toSpeakableText("Look:\n```\nx = 1\n```\nDone")).toBe("Look: Done")
  })
})
