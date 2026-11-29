import { describe, it, expect } from "vitest"
import { takeSpeakableChunks, MIN_CHUNK_CHARS } from "@/lib/voice/sentences"

describe("takeSpeakableChunks", () => {
  const long1 = "Fractions are just parts of a whole thing, like slices of pizza."
  const long2 = "If you cut a pizza into eight slices, each slice is one eighth!"

  it("holds back an unfinished sentence while streaming", () => {
    const r = takeSpeakableChunks("Fractions are just parts of a wh", 0, false)
    expect(r.chunks).toEqual([])
    expect(r.nextIndex).toBe(0)
  })

  it("emits complete sentences and resumes from the right place", () => {
    const text = `${long1} ${long2} Now try`
    const first = takeSpeakableChunks(text, 0, false)
    expect(first.chunks).toEqual([long1, long2])
    const more = `${text} this one.`
    const second = takeSpeakableChunks(more, first.nextIndex, true)
    expect(second.chunks).toEqual(["Now try this one."])
    expect(second.nextIndex).toBe(more.length)
  })

  it("merges short sentences up to the minimum chunk size", () => {
    const text = "Brilliant! Well done. You got it right, that is three in a row now. "
    const r = takeSpeakableChunks(text, 0, false)
    expect(r.chunks).toHaveLength(1)
    expect(r.chunks[0].length).toBeGreaterThanOrEqual(MIN_CHUNK_CHARS)
  })

  it("flushes a short tail when final", () => {
    expect(takeSpeakableChunks("Great job!", 0, true).chunks).toEqual(["Great job!"])
    expect(takeSpeakableChunks("", 0, true).chunks).toEqual([])
  })

  it("does not split decimals", () => {
    const r = takeSpeakableChunks("Half of one is 0.5 and a quarter is 0.25, which is smaller than a half.", 0, true)
    expect(r.chunks).toHaveLength(1)
  })
})
