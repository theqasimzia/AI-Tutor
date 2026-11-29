import { getGameTemplate, type GameDefinition, type GameItem } from "./registry"

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function normaliseAnswer(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ")
}

export function answersMatch(a: string, b: string): boolean {
  return normaliseAnswer(a) === normaliseAnswer(b)
}

const clean = (s: unknown) => (typeof s === "string" ? s.trim() : "")

/** Ensure 2–3 distinct wrong options, borrowing other items' answers if the AI gave too few. */
function withDistractors(item: GameItem, pool: string[], want: number): GameItem {
  const seen = new Set([normaliseAnswer(item.answer)])
  const distractors: string[] = []
  for (const d of [...(item.distractors ?? []), ...shuffle(pool)]) {
    const v = clean(d)
    if (!v || seen.has(normaliseAnswer(v))) continue
    seen.add(normaliseAnswer(v))
    distractors.push(v)
    if (distractors.length >= want) break
  }
  return { ...item, distractors }
}

/**
 * Repair AI-generated game content so each template gets data it can render.
 * Returns null if too little usable content remains.
 */
export function sanitizeGame(def: GameDefinition): GameDefinition | null {
  const template = getGameTemplate(def.gameType)
  if (!template) return null

  let items: GameItem[] = (Array.isArray(def.items) ? def.items : [])
    .map((it) => ({
      question: clean(it?.question),
      answer: clean(it?.answer),
      distractors: Array.isArray(it?.distractors) ? it.distractors.map(clean).filter(Boolean) : undefined,
    }))
    .filter((it) => it.question && it.answer)

  switch (def.gameType) {
    case "word-builder":
      items = items
        .map((it) => ({ ...it, answer: it.answer.replace(/[^a-zA-Z]/g, "") }))
        .filter((it) => it.answer.length >= 2 && it.answer.length <= 14)
      break
    case "fill-the-gap":
      items = items.map((it) =>
        /_{2,}/.test(it.question) ? { ...it, question: it.question.replace(/_{2,}/, "___") } : { ...it, question: `${it.question} ___` }
      )
      break
    case "match-pairs": {
      const seen = new Set<string>()
      items = items.filter((it) => {
        const k = normaliseAnswer(it.answer)
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
      break
    }
    case "sort-it": {
      // Keep the 3 most common groups
      const counts = new Map<string, { label: string; n: number }>()
      for (const it of items) {
        const k = normaliseAnswer(it.answer)
        const c = counts.get(k) ?? { label: it.answer, n: 0 }
        c.n++
        counts.set(k, c)
      }
      const keep = new Set(
        [...counts.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 3).map(([k]) => k)
      )
      items = items
        .filter((it) => keep.has(normaliseAnswer(it.answer)))
        .map((it) => ({ ...it, answer: counts.get(normaliseAnswer(it.answer))!.label }))
      if (keep.size < 2) return null
      break
    }
  }

  items = items.slice(0, template.maxItems)
  if (items.length < Math.min(3, template.minItems)) return null

  if (template.needsDistractors) {
    const pool = items.map((it) => it.answer)
    const want = def.gameType === "speed-quiz" ? 3 : 2
    items = items.map((it) => withDistractors(it, pool, want))
    if (items.some((it) => (it.distractors?.length ?? 0) < 1)) return null
  }

  const difficulty = ["easy", "medium", "hard"].includes(def.difficulty) ? def.difficulty : "medium"
  return { ...def, title: clean(def.title) || template.name, items, difficulty }
}
