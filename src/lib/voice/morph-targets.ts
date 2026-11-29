import type { MouthShape } from "./visemes"

/**
 * Map the avatar's 3-axis mouth pose onto whatever blend shapes a GLTF model provides.
 * Supports the two common conventions:
 *  - Oculus / Ready Player Me visemes: viseme_aa, viseme_E, viseme_I, viseme_O, viseme_U, viseme_PP, viseme_sil …
 *  - ARKit blendshapes: jawOpen, mouthFunnel, mouthPucker, mouthStretchLeft/Right, mouthSmileLeft/Right
 * Returns weights (0–1) only for morph targets that exist in `available`.
 */
export function mouthToMorphWeights(mouth: MouthShape, available: Iterable<string>): Record<string, number> {
  const names = new Set(available)
  const { open, wide, round } = mouth
  const clamp = (v: number) => Math.max(0, Math.min(1, v))
  const out: Record<string, number> = {}
  const set = (name: string, v: number) => {
    if (names.has(name)) out[name] = clamp(v)
  }

  const hasOculus = [...names].some((n) => n.startsWith("viseme_"))
  if (hasOculus) {
    const neutral = 1 - Math.max(wide, round)
    set("viseme_aa", open * neutral)
    set("viseme_E", open * wide)
    set("viseme_I", wide * (1 - open))
    set("viseme_O", open * round)
    set("viseme_U", round * (1 - open))
    set("viseme_PP", open < 0.05 && wide > 0 ? 0.6 : 0)
    set("viseme_sil", open < 0.02 && wide < 0.02 && round < 0.02 ? 1 : 0)
  }

  // ARKit-style (also applied alongside Oculus if both exist — jawOpen drives the jaw bone shape)
  set("jawOpen", open * 0.8)
  set("mouthOpen", open)
  set("mouthFunnel", round * open)
  set("mouthPucker", round * (1 - open * 0.5))
  set("mouthStretchLeft", wide * 0.6)
  set("mouthStretchRight", wide * 0.6)
  set("mouthSmileLeft", wide * 0.3)
  set("mouthSmileRight", wide * 0.3)
  return out
}

/** Names used for blinking, in order of preference. */
export const BLINK_TARGETS = ["eyeBlinkLeft", "eyeBlinkRight", "eyesClosed", "blink"]
