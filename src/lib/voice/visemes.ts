/**
 * Azure viseme timeline → mouth shape.
 *
 * Azure emits viseme IDs 0–21 (https://learn.microsoft.com/azure/ai-services/speech-service/how-to-speech-synthesis-viseme).
 * Each maps to a simple 3-axis mouth pose used by the avatar:
 *   open  — jaw drop (0 closed → 1 fully open)
 *   wide  — lip spread (0 neutral → 1 wide smile shape)
 *   round — lip rounding/pucker (0 neutral → 1 "oo")
 * These axes map cleanly onto blend shapes (jawOpen / mouthStretch / mouthPucker) if a
 * GLTF avatar with morph targets replaces the procedural one later.
 */

export type VisemeEvent = { t: number; id: number } // t = audio offset in ms

export type MouthShape = { open: number; wide: number; round: number }

export const MOUTH_REST: MouthShape = { open: 0, wide: 0, round: 0 }

const SHAPES: Record<number, MouthShape> = {
  0: MOUTH_REST, // silence
  1: { open: 0.55, wide: 0.35, round: 0 }, // æ ə ʌ
  2: { open: 0.9, wide: 0.2, round: 0 }, // ɑ
  3: { open: 0.65, wide: 0, round: 0.45 }, // ɔ
  4: { open: 0.5, wide: 0.45, round: 0 }, // ɛ ʊ
  5: { open: 0.4, wide: 0.1, round: 0.3 }, // ɝ
  6: { open: 0.3, wide: 0.75, round: 0 }, // j i ɪ
  7: { open: 0.2, wide: 0, round: 0.9 }, // w u
  8: { open: 0.45, wide: 0, round: 0.7 }, // o
  9: { open: 0.75, wide: 0.15, round: 0.25 }, // aʊ
  10: { open: 0.55, wide: 0.1, round: 0.5 }, // ɔɪ
  11: { open: 0.8, wide: 0.35, round: 0 }, // aɪ
  12: { open: 0.45, wide: 0.2, round: 0 }, // h
  13: { open: 0.3, wide: 0.05, round: 0.45 }, // ɹ
  14: { open: 0.4, wide: 0.3, round: 0 }, // l
  15: { open: 0.15, wide: 0.6, round: 0 }, // s z
  16: { open: 0.25, wide: 0.1, round: 0.6 }, // ʃ tʃ dʒ ʒ
  17: { open: 0.25, wide: 0.35, round: 0 }, // ð
  18: { open: 0.12, wide: 0.4, round: 0 }, // f v
  19: { open: 0.25, wide: 0.4, round: 0 }, // d t n θ
  20: { open: 0.35, wide: 0.25, round: 0 }, // k g ŋ
  21: { open: 0, wide: 0.1, round: 0 }, // p b m
}

export function visemeShape(id: number): MouthShape {
  return SHAPES[id] ?? MOUTH_REST
}

function lerp(a: number, b: number, k: number) {
  return a + (b - a) * k
}

/**
 * Mouth shape at playback time `tMs`. Blends from the active viseme toward the next one
 * over the final `blendMs` of the active viseme so the mouth moves smoothly.
 * `visemes` must be sorted by `t`.
 */
export function mouthAt(visemes: VisemeEvent[], tMs: number, blendMs = 60): MouthShape {
  if (visemes.length === 0 || tMs < visemes[0].t) return MOUTH_REST

  // Binary search for the last event with t <= tMs
  let lo = 0
  let hi = visemes.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (visemes[mid].t <= tMs) lo = mid
    else hi = mid - 1
  }

  const current = visemeShape(visemes[lo].id)
  const next = visemes[lo + 1]
  if (!next) return current

  const remaining = next.t - tMs
  if (remaining >= blendMs) return current

  const k = 1 - remaining / blendMs
  const target = visemeShape(next.id)
  return {
    open: lerp(current.open, target.open, k),
    wide: lerp(current.wide, target.wide, k),
    round: lerp(current.round, target.round, k),
  }
}

/** Strip markdown and other symbols so the TTS voice doesn't read them aloud. */
export function toSpeakableText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_#>~|]+/g, " ")
    .replace(/\p{Extended_Pictographic}/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
}
