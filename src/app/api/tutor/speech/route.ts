import { getServerSession } from "next-auth"
import { z } from "zod"
import { authOptions } from "@/lib/auth"
import { synthesizeSpeech, synthesizeSpeechWithVisemes } from "@/lib/voice/azure-tts"
import { AVATARS } from "@/lib/avatars"
import { rateLimit } from "@/lib/rate-limit"

const allowedVoices = new Set<string>([
  ...AVATARS.map((a) => a.voice),
  ...(process.env.AZURE_TTS_VOICE ? [process.env.AZURE_TTS_VOICE] : []),
])

const bodySchema = z.object({
  text: z.string().min(1).max(4000),
  voice: z
    .string()
    .max(120)
    .refine((v) => allowedVoices.has(v), "Unsupported voice")
    .optional(),
  /** When true, respond with JSON `{ audio: base64 mp3, visemes: [{ t, id }] }` for lip-sync. */
  visemes: z.boolean().optional(),
})

export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 })
  }

  // Streamed replies are spoken in several chunks, so allow bursts — but cap runaway cost
  const rl = rateLimit(`tts:${session.user.id}`, { maxAttempts: 120, windowMs: 60_000 })
  if (!rl.success) return new Response("Too many speech requests", { status: 429 })

  let json: unknown
  try {
    json = await req.json()
  } catch {
    return new Response("Invalid JSON", { status: 400 })
  }

  const parsed = bodySchema.safeParse(json)
  if (!parsed.success) {
    return new Response(parsed.error.issues[0]?.message ?? "Invalid body", {
      status: 400,
    })
  }

  const { text, voice, visemes } = parsed.data

  try {
    if (visemes) {
      const result = await synthesizeSpeechWithVisemes(text, { voice })
      return Response.json(
        {
          audio: Buffer.from(result.audio).toString("base64"),
          visemes: result.visemes,
        },
        { headers: { "Cache-Control": "private, max-age=3600" } }
      )
    }

    const audio = await synthesizeSpeech(text, { voice })
    return new Response(audio, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, max-age=3600",
      },
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : "TTS error"
    return new Response(msg, { status: 502 })
  }
}
