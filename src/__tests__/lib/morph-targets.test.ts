import { describe, it, expect } from "vitest"
import { mouthToMorphWeights } from "@/lib/voice/morph-targets"
import { MOUTH_REST } from "@/lib/voice/visemes"

const OCULUS = ["viseme_sil", "viseme_PP", "viseme_aa", "viseme_E", "viseme_I", "viseme_O", "viseme_U"]
const ARKIT = ["jawOpen", "mouthFunnel", "mouthPucker", "mouthStretchLeft", "mouthStretchRight", "eyeBlinkLeft"]

describe("mouthToMorphWeights", () => {
  it("only returns targets the model has", () => {
    const w = mouthToMorphWeights({ open: 1, wide: 0, round: 0 }, ["jawOpen"])
    expect(Object.keys(w)).toEqual(["jawOpen"])
    expect(mouthToMorphWeights({ open: 1, wide: 0, round: 0 }, [])).toEqual({})
  })

  it("drives ARKit jaw/pucker/stretch from the pose", () => {
    const open = mouthToMorphWeights({ open: 1, wide: 0, round: 0 }, ARKIT)
    expect(open.jawOpen).toBeGreaterThan(0.5)
    expect(open.mouthPucker).toBe(0)
    const oo = mouthToMorphWeights({ open: 0.2, wide: 0, round: 0.9 }, ARKIT)
    expect(oo.mouthPucker).toBeGreaterThan(0.6)
    const ee = mouthToMorphWeights({ open: 0.3, wide: 0.8, round: 0 }, ARKIT)
    expect(ee.mouthStretchLeft).toBeCloseTo(ee.mouthStretchRight)
    expect(ee.mouthStretchLeft).toBeGreaterThan(0.3)
  })

  it("picks the matching Oculus viseme", () => {
    const aa = mouthToMorphWeights({ open: 0.9, wide: 0, round: 0 }, OCULUS)
    expect(aa.viseme_aa).toBeGreaterThan(aa.viseme_O)
    const o = mouthToMorphWeights({ open: 0.6, wide: 0, round: 0.8 }, OCULUS)
    expect(o.viseme_O).toBeGreaterThan(o.viseme_aa)
    expect(mouthToMorphWeights(MOUTH_REST, OCULUS).viseme_sil).toBe(1)
  })

  it("keeps every weight in 0..1", () => {
    const w = mouthToMorphWeights({ open: 2, wide: 2, round: 2 }, [...OCULUS, ...ARKIT])
    for (const v of Object.values(w)) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })
})
