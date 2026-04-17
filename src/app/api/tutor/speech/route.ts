import { getServerSession } from "next-auth"
import { z } from "zod"
import { authOptions } from "@/lib/auth"
import { synthesizeSpeech } from "@/lib/voice/azure-tts"

const bodySchema = z.object({
  text: z.string().min(1).max(4000),
  voice: z.string().max(120).optional(),
})

export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 })
  }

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

  try {
    const audio = await synthesizeSpeech(parsed.data.text, {
      voice: parsed.data.voice,
    })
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
