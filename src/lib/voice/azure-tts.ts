/** Azure Cognitive Services — Neural TTS (REST). */

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

export function buildSsml(text: string, voiceName: string): string {
  const safe = escapeXml(text.trim())
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-GB">
  <voice name="${escapeXml(voiceName)}">${safe}</voice>
</speak>`
}

export async function synthesizeSpeech(
  text: string,
  options?: { voice?: string; region?: string }
): Promise<ArrayBuffer> {
  const key = process.env.AZURE_SPEECH_KEY
  const region = options?.region ?? process.env.AZURE_SPEECH_REGION
  if (!key || !region) {
    throw new Error("AZURE_SPEECH_KEY and AZURE_SPEECH_REGION must be set")
  }

  const voice =
    options?.voice ??
    process.env.AZURE_TTS_VOICE ??
    "en-GB-SoniaNeural"

  const url = `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`
  const ssml = buildSsml(text.slice(0, 4000), voice)

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": key,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-16khz-128kbitrate-mono-mp3",
      "User-Agent": "TutorInAcademy/1.0",
    },
    body: ssml,
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => "")
    throw new Error(`Azure TTS failed (${res.status}): ${errText.slice(0, 200)}`)
  }

  return res.arrayBuffer()
}
