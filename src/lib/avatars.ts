/**
 * Tutor avatar catalogue. Stored on `Student.avatar` by id.
 * Procedural (built from primitives in `components/avatar/tutor-avatar.tsx`) until GLTF
 * models with blend shapes are added — keep ids stable so saved choices survive that swap.
 */

export type AvatarAccessory =
  | "antenna"
  | "pointy-ears"
  | "round-ears"
  | "horns"
  | "tufts"
  | "twin-antennae"

export type AvatarConfig = {
  id: string
  name: string
  tagline: string
  headColor: string
  faceColor: string
  accentColor: string
  eyeColor: string
  accessory: AvatarAccessory
  /** Azure neural voice used for this tutor. */
  voice: string
}

export const AVATARS = [
  {
    id: "nova",
    name: "Nova",
    tagline: "A friendly robot who loves puzzles",
    headColor: "#38bdf8",
    faceColor: "#e0f2fe",
    accentColor: "#f59e0b",
    eyeColor: "#0f172a",
    accessory: "antenna",
    voice: "en-GB-SoniaNeural",
  },
  {
    id: "pip",
    name: "Pip",
    tagline: "A quick-thinking fox",
    headColor: "#f97316",
    faceColor: "#fff7ed",
    accentColor: "#7c2d12",
    eyeColor: "#1c1917",
    accessory: "pointy-ears",
    voice: "en-GB-RyanNeural",
  },
  {
    id: "bramble",
    name: "Bramble",
    tagline: "A patient bear who explains things slowly",
    headColor: "#a16207",
    faceColor: "#fef3c7",
    accentColor: "#713f12",
    eyeColor: "#1c1917",
    accessory: "round-ears",
    voice: "en-GB-ThomasNeural",
  },
  {
    id: "luna",
    name: "Luna",
    tagline: "A curious explorer from another planet",
    headColor: "#a78bfa",
    faceColor: "#ede9fe",
    accentColor: "#f0abfc",
    eyeColor: "#1e1b4b",
    accessory: "twin-antennae",
    voice: "en-GB-LibbyNeural",
  },
  {
    id: "sage",
    name: "Sage",
    tagline: "A wise owl who asks great questions",
    headColor: "#64748b",
    faceColor: "#f1f5f9",
    accentColor: "#eab308",
    eyeColor: "#0f172a",
    accessory: "tufts",
    voice: "en-GB-MaisieNeural",
  },
  {
    id: "ziggy",
    name: "Ziggy",
    tagline: "A cheerful monster who loves games",
    headColor: "#22c55e",
    faceColor: "#dcfce7",
    accentColor: "#fde047",
    eyeColor: "#14532d",
    accessory: "horns",
    voice: "en-GB-OliverNeural",
  },
] as const satisfies readonly AvatarConfig[]

export type AvatarId = (typeof AVATARS)[number]["id"]

export const AVATAR_IDS = AVATARS.map((a) => a.id) as [AvatarId, ...AvatarId[]]

export const DEFAULT_AVATAR_ID: AvatarId = "nova"

/** Resolve a stored `Student.avatar` value (may be null, a legacy URL, or an unknown id). */
export function getAvatar(id: string | null | undefined): AvatarConfig {
  return AVATARS.find((a) => a.id === id) ?? AVATARS[0]
}
