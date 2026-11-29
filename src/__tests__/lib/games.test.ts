import { describe, it, expect } from "vitest"
import { GAME_TEMPLATES, type GameDefinition } from "@/lib/games/registry"
import { answersMatch, sanitizeGame, shuffle } from "@/lib/games/sanitize"
import { buildTutorTools } from "@/lib/ai/tools"

const def = (over: Partial<GameDefinition>): GameDefinition => ({
  gameType: "speed-quiz",
  title: "Round",
  difficulty: "medium",
  items: [],
  ...over,
})

describe("game registry", () => {
  it("has unique ids and sane item bounds", () => {
    const ids = GAME_TEMPLATES.map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const g of GAME_TEMPLATES) expect(g.minItems).toBeLessThanOrEqual(g.maxItems)
  })
})

describe("buildTutorTools", () => {
  it("offers launch_game only for enabled games", () => {
    expect(buildTutorTools([])).not.toHaveProperty("launch_game")
    const tools = buildTutorTools(GAME_TEMPLATES.slice(0, 2))
    expect(tools).toHaveProperty("launch_game")
    const description = "launch_game" in tools ? tools.launch_game.description : ""
    expect(description).toContain(GAME_TEMPLATES[0].id)
    expect(description).not.toContain(GAME_TEMPLATES[3].id)
  })
})

describe("shuffle / answersMatch", () => {
  it("keeps all elements", () => {
    expect(shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4])
  })
  it("compares case- and space-insensitively", () => {
    expect(answersMatch("  Adverb ", "adverb")).toBe(true)
    expect(answersMatch("3/4", "0.75")).toBe(false)
  })
})

describe("sanitizeGame", () => {
  it("rejects unknown templates and too-few items", () => {
    expect(sanitizeGame(def({ gameType: "nope" as never, items: [] }))).toBeNull()
    expect(sanitizeGame(def({ items: [{ question: "a", answer: "b" }] }))).toBeNull()
  })

  it("tops up distractors from other answers", () => {
    const g = sanitizeGame(
      def({
        items: [
          { question: "2+2", answer: "4" },
          { question: "3+3", answer: "6" },
          { question: "4+4", answer: "8" },
          { question: "5+5", answer: "10" },
        ],
      })
    )!
    for (const it of g.items) {
      expect(it.distractors!.length).toBe(3)
      expect(it.distractors).not.toContain(it.answer)
    }
  })

  it("cleans word-builder answers to letters only", () => {
    const g = sanitizeGame(
      def({
        gameType: "word-builder",
        items: [
          { question: "big cat", answer: "Lion!" },
          { question: "red fruit", answer: "app le" },
          { question: "sky colour", answer: "blue" },
          { question: "x", answer: "1" },
        ],
      })
    )!
    expect(g.items.map((i) => i.answer)).toEqual(["Lion", "apple", "blue"])
  })

  it("adds a gap to fill-the-gap sentences that lack one", () => {
    const g = sanitizeGame(
      def({
        gameType: "fill-the-gap",
        items: [
          { question: "The cat ____ on the mat.", answer: "sat", distractors: ["sit"] },
          { question: "Seven times eight is", answer: "56", distractors: ["54"] },
          { question: "I ___ happy.", answer: "am", distractors: ["is"] },
        ],
      })
    )!
    expect(g.items[0].question).toBe("The cat ___ on the mat.")
    expect(g.items[1].question).toBe("Seven times eight is ___")
  })

  it("keeps at most 3 sort-it groups and needs at least 2", () => {
    const items = ["noun", "verb", "adjective", "adverb"].flatMap((grp, gi) =>
      Array.from({ length: 4 - gi }, (_, i) => ({ question: `${grp}${i}`, answer: grp }))
    )
    const g = sanitizeGame(def({ gameType: "sort-it", items }))!
    expect(new Set(g.items.map((i) => i.answer))).toEqual(new Set(["noun", "verb", "adjective"]))
    expect(
      sanitizeGame(
        def({
          gameType: "sort-it",
          items: [1, 2, 3, 4].map((n) => ({ question: `${n}`, answer: "even" })),
        })
      )
    ).toBeNull()
  })

  it("dedupes match-pairs answers and fixes bad difficulty", () => {
    const g = sanitizeGame(
      def({
        gameType: "match-pairs",
        difficulty: "extreme" as never,
        items: [
          { question: "1/2", answer: "0.5" },
          { question: "2/4", answer: "0.5" },
          { question: "1/4", answer: "0.25" },
          { question: "3/4", answer: "0.75" },
        ],
      })
    )!
    expect(g.items).toHaveLength(3)
    expect(g.difficulty).toBe("medium")
  })
})
