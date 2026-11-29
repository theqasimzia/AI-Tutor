/**
 * Real-time engagement estimate for a tutoring session, from observable behaviour:
 * how quickly the child replies, how much they write, recent accuracy, and whether
 * replies are slowing down. Recomputed on every chat turn and fed back into the prompt.
 */

export type EngagementLevel = "high" | "medium" | "low"

export type EngagementResult = {
  score: number // 0–100
  level: EngagementLevel
  signals: string[]
}

export type Turn = { role: "user" | "assistant"; content: string; at: Date }

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** Seconds → 0–1 (≤15 s is fully engaged, ≥150 s is disengaged). */
function latencyScore(seconds: number) {
  return clamp01(1 - (seconds - 15) / 135)
}

/** Words per reply → 0–1 (one-word answers are fine for quizzes, so floor at 0.3). */
function lengthScore(words: number) {
  return clamp01(0.3 + (words - 1) * 0.12)
}

export function computeEngagement(turns: Turn[], recentAccuracy?: number | null): EngagementResult {
  const latencies: number[] = []
  const wordCounts: number[] = []
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i]
    if (t.role !== "user") continue
    wordCounts.push(t.content.trim().split(/\s+/).filter(Boolean).length)
    const prev = turns[i - 1]
    if (prev?.role === "assistant") {
      latencies.push(Math.max(0, (t.at.getTime() - prev.at.getTime()) / 1000))
    }
  }

  const signals: string[] = []
  if (latencies.length < 2) {
    return { score: 70, level: "medium", signals: ["not enough replies yet"] }
  }

  const recentLat = latencies.slice(-3)
  const medLat = median(recentLat)
  const lat = latencyScore(medLat)
  if (medLat > 90) signals.push("replying slowly")
  else if (medLat < 20) signals.push("replying quickly")

  const recentWords = wordCounts.slice(-3)
  const avgWords = recentWords.reduce((a, b) => a + b, 0) / recentWords.length
  const len = lengthScore(avgWords)
  if (avgWords <= 1.5) signals.push("very short answers")

  // Slowing down: recent median latency much worse than the earlier median
  let trendPenalty = 0
  if (latencies.length >= 5) {
    const earlier = median(latencies.slice(0, -3))
    if (medLat > earlier * 2 && medLat - earlier > 20) {
      trendPenalty = 0.15
      signals.push("slowing down")
    }
  }

  const acc = recentAccuracy == null ? 0.7 : clamp01(recentAccuracy)
  if (recentAccuracy != null && recentAccuracy < 0.4) signals.push("struggling with questions")

  const raw = 0.45 * lat + 0.25 * len + 0.3 * acc - trendPenalty
  const score = Math.round(clamp01(raw) * 100)
  const level: EngagementLevel = score >= 70 ? "high" : score >= 40 ? "medium" : "low"
  return { score, level, signals }
}
