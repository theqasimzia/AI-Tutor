/** Adaptive difficulty: step up after sustained success, down after struggle. */

export const DIFFICULTIES = ["easy", "medium", "hard"] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export function isDifficulty(v: unknown): v is Difficulty {
  return typeof v === "string" && (DIFFICULTIES as readonly string[]).includes(v)
}

export const STEP_UP_ACCURACY = 0.85
export const STEP_DOWN_ACCURACY = 0.5
/** Fewer graded items than this and we don't move. */
export const MIN_ITEMS_TO_ADJUST = 3

/**
 * Decide the next difficulty from the most recent graded attempts (newest first).
 * Uses up to the last 5 attempts, weighting newer ones more heavily.
 */
export function adjustDifficulty(
  current: Difficulty,
  recent: { correct: number; total: number }[]
): Difficulty {
  const window = recent.slice(0, 5)
  let weightedCorrect = 0
  let weightedTotal = 0
  let items = 0
  window.forEach((r, i) => {
    if (r.total <= 0) return
    const w = 1 / (i + 1)
    weightedCorrect += w * r.correct
    weightedTotal += w * r.total
    items += r.total
  })
  if (items < MIN_ITEMS_TO_ADJUST || weightedTotal === 0) return current

  const accuracy = weightedCorrect / weightedTotal
  const idx = DIFFICULTIES.indexOf(current)
  if (accuracy >= STEP_UP_ACCURACY) return DIFFICULTIES[Math.min(idx + 1, DIFFICULTIES.length - 1)]
  if (accuracy < STEP_DOWN_ACCURACY) return DIFFICULTIES[Math.max(idx - 1, 0)]
  return current
}

/** Rolling confidence 0–1: blend previous confidence with the latest attempt's accuracy. */
export function updateConfidence(previous: number, correct: number, total: number, weight = 0.35) {
  if (total <= 0) return previous
  const acc = correct / total
  return Math.round((previous * (1 - weight) + acc * weight) * 1000) / 1000
}
