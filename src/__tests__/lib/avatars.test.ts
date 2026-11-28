import { describe, it, expect } from "vitest"
import { AVATARS, DEFAULT_AVATAR_ID, getAvatar } from "@/lib/avatars"
import { updateStudentAvatarSchema } from "@/lib/validations"

const studentId = "clh1234567890abcdefghijklm"

describe("avatar catalogue", () => {
  it("has unique ids", () => {
    const ids = AVATARS.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it("falls back to the default for null, legacy URLs and unknown ids", () => {
    expect(getAvatar(null).id).toBe(DEFAULT_AVATAR_ID)
    expect(getAvatar("https://example.com/me.png").id).toBe(DEFAULT_AVATAR_ID)
    expect(getAvatar("dragon").id).toBe(DEFAULT_AVATAR_ID)
    expect(getAvatar("pip").name).toBe("Pip")
  })
})

describe("updateStudentAvatarSchema", () => {
  it("accepts catalogue ids", () => {
    expect(updateStudentAvatarSchema.safeParse({ studentId, avatarId: "luna" }).success).toBe(true)
  })

  it("rejects unknown ids", () => {
    expect(updateStudentAvatarSchema.safeParse({ studentId, avatarId: "dragon" }).success).toBe(false)
  })
})
