/** Azure Cognitive Services — Neural TTS (REST, plus Speech SDK for viseme events). */

import type { VisemeEvent } from "./visemes"

const DEFAULT_VOICE = "en-GB-SoniaNeural"

function getAzureCredentials(regionOverride?: string) {
  const key = process.env.AZURE_SPEECH_KEY
  const region = regionOverride ?? process.env.AZURE_SPEECH_REGION
  if (!key || !region) {
    throw new Error("AZURE_SPEECH_KEY and AZURE_SPEECH_REGION must be set")
  }
  return { key, region }
}

function resolveVoice(voice?: string) {
  return voice ?? process.env.AZURE_TTS_VOICE ?? DEFAULT_VOICE
}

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
  const { key, region } = getAzureCredentials(options?.region)
  const voice = resolveVoice(options?.voice)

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

/**
 * Synthesise speech and collect Azure viseme events for avatar lip-sync.
 * Uses the Speech SDK (the REST endpoint does not emit visemes). Viseme offsets are
 * converted from 100-ns ticks to milliseconds relative to the start of the audio.
 */
export async function synthesizeSpeechWithVisemes(
  text: string,
  options?: { voice?: string; region?: string }
): Promise<{ audio: ArrayBuffer; visemes: VisemeEvent[] }> {
  const { key, region } = getAzureCredentials(options?.region)
  const voice = resolveVoice(options?.voice)
  const sdk = await import("microsoft-cognitiveservices-speech-sdk")

  const config = sdk.SpeechConfig.fromSubscription(key, region)
  config.speechSynthesisVoiceName = voice
  config.speechSynthesisOutputFormat =
    sdk.SpeechSynthesisOutputFormat.Audio16Khz128KBitRateMonoMp3

  // null audio config → keep audio in the result instead of playing it on the server
  const synthesizer = new sdk.SpeechSynthesizer(config, null)
  const visemes: VisemeEvent[] = []
  synthesizer.visemeReceived = (_sender, e) => {
    visemes.push({ t: Math.round(e.audioOffset / 10_000), id: e.visemeId })
  }

  const ssml = buildSsml(text.slice(0, 4000), voice)

  try {
    const audio = await new Promise<ArrayBuffer>((resolve, reject) => {
      synthesizer.speakSsmlAsync(
        ssml,
        (result) => {
          if (result.reason === sdk.ResultReason.SynthesizingAudioCompleted) {
            resolve(result.audioData)
          } else {
            reject(new Error(`Azure TTS failed: ${result.errorDetails ?? "unknown error"}`))
          }
        },
        (err) => reject(new Error(`Azure TTS failed: ${err}`))
      )
    })
    visemes.sort((a, b) => a.t - b.t)
    return { audio, visemes }
  } finally {
    synthesizer.close()
  }
}
