/**
 * SM-2 spaced repetition (SuperMemo 2), applied per student per topic.
 * Each graded practice of a topic gives a quality score 0–5; the next review is scheduled
 * further out the more reliably the topic is recalled.
 */

export type SrsState = {
  easeFactor: number
  intervalDays: number
  repetitions: number
}

export const SRS_INITIAL: SrsState = { easeFactor: 2.5, intervalDays: 0, repetitions: 0 }

const DAY_MS = 24 * 60 * 60 * 1000

/** Map a graded attempt (e.g. 4/5 game items correct) to SM-2 quality 0–5. */
export function qualityFromAccuracy(correct: number, total: number): number {
  if (total <= 0) return 0
  const acc = Math.max(0, Math.min(1, correct / total))
  if (acc >= 0.95) return 5
  if (acc >= 0.8) return 4
  if (acc >= 0.6) return 3
  if (acc >= 0.4) return 2
  if (acc > 0) return 1
  return 0
}

export function scheduleReview(
  state: SrsState,
  quality: number,
  now: Date = new Date()
): SrsState & { nextReviewAt: Date } {
  const q = Math.max(0, Math.min(5, Math.round(quality)))
  let { repetitions, intervalDays } = state

  if (q < 3) {
    // Lapse: start again, review tomorrow
    repetitions = 0
    intervalDays = 1
  } else {
    repetitions += 1
    if (repetitions === 1) intervalDays = 1
    else if (repetitions === 2) intervalDays = 6
    else intervalDays = Math.max(1, Math.round(intervalDays * state.easeFactor))
  }

  const easeFactor = Math.max(1.3, state.easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))

  return {
    easeFactor: Math.round(easeFactor * 100) / 100,
    intervalDays,
    repetitions,
    nextReviewAt: new Date(now.getTime() + intervalDays * DAY_MS),
  }
}

export function isDue(nextReviewAt: Date | null | undefined, now: Date = new Date()): boolean {
  return !!nextReviewAt && nextReviewAt.getTime() <= now.getTime()
}
