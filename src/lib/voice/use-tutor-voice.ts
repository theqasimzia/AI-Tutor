"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { MOUTH_REST, mouthAt, toSpeakableText, type MouthShape, type VisemeEvent } from "./visemes"

export type TutorVoiceState = "idle" | "loading" | "speaking"

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

/**
 * Plays tutor speech from `/api/tutor/speech` (with Azure visemes) through a single
 * audio channel and exposes `getMouth()` for the avatar to sample every animation frame.
 * Starting a new utterance cancels the previous one. If Azure is unavailable (not
 * configured, bad key, network) it falls back to the browser's speechSynthesis, with the
 * mouth driven by word-boundary events instead of visemes.
 */
export function useTutorVoice({ voice }: { voice?: string } = {}) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const urlRef = useRef<string | null>(null)
  const visemesRef = useRef<VisemeEvent[]>([])
  const requestIdRef = useRef(0)
  const browserSpeechRef = useRef(false)
  const lastBoundaryRef = useRef(0)
  const [state, setState] = useState<TutorVoiceState>("idle")
  const [activeKey, setActiveKey] = useState<string | null>(null)

  const release = useCallback(() => {
    const audio = audioRef.current
    if (audio) {
      audio.onended = null
      audio.pause()
      audio.removeAttribute("src")
      audio.load()
    }
    audioRef.current = null
    if (browserSpeechRef.current) {
      browserSpeechRef.current = false
      window.speechSynthesis?.cancel()
    }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = null
    visemesRef.current = []
  }, [])

  const stop = useCallback(() => {
    requestIdRef.current++
    release()
    setState("idle")
    setActiveKey(null)
  }, [release])

  const speakWithBrowser = useCallback(
    (text: string, requestId: number): boolean => {
      if (typeof window === "undefined" || !window.speechSynthesis) return false
      const synth = window.speechSynthesis
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = "en-GB"
      const gbVoice = synth.getVoices().find((v) => v.lang === "en-GB" || v.lang === "en_GB")
      if (gbVoice) utterance.voice = gbVoice
      utterance.onstart = () => {
        lastBoundaryRef.current = performance.now()
        if (requestId === requestIdRef.current) setState("speaking")
      }
      utterance.onboundary = () => {
        lastBoundaryRef.current = performance.now()
      }
      utterance.onend = utterance.onerror = () => {
        if (requestId === requestIdRef.current) stop()
      }
      browserSpeechRef.current = true
      synth.cancel()
      synth.speak(utterance)
      return true
    },
    [stop]
  )

  /** Speak `text`. `key` identifies the source (e.g. message id) so UI can show which one is playing. */
  const speak = useCallback(
    async (text: string, key?: string) => {
      const speakable = toSpeakableText(text).slice(0, 4000)
      if (!speakable) return

      release()
      const requestId = ++requestIdRef.current
      setState("loading")
      setActiveKey(key ?? null)

      let data: { audio: string; visemes: VisemeEvent[] }
      try {
        const res = await fetch("/api/tutor/speech", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: speakable, voice, visemes: true }),
        })
        if (!res.ok) {
          const err = await res.text().catch(() => "")
          throw new Error(err || `Speech failed (${res.status})`)
        }
        data = await res.json()
      } catch (e) {
        if (requestId !== requestIdRef.current) return
        console.warn("Azure TTS unavailable, using browser speech:", e)
        if (speakWithBrowser(speakable, requestId)) return
        stop()
        throw e
      }
      if (requestId !== requestIdRef.current) return

      try {
        const url = URL.createObjectURL(base64ToBlob(data.audio, "audio/mpeg"))
        const audio = new Audio(url)
        urlRef.current = url
        audioRef.current = audio
        visemesRef.current = data.visemes ?? []
        audio.onended = () => {
          if (requestId === requestIdRef.current) stop()
        }

        await audio.play()
        if (requestId === requestIdRef.current) setState("speaking")
      } catch (e) {
        if (requestId === requestIdRef.current) stop()
        throw e
      }
    },
    [voice, release, stop, speakWithBrowser]
  )

  /** Current mouth pose; cheap enough to call from `useFrame`. */
  const getMouth = useCallback((): MouthShape => {
    if (browserSpeechRef.current) {
      // Envelope that re-opens on every spoken word boundary
      const now = performance.now()
      const env = Math.max(0, 1 - (now - lastBoundaryRef.current) / 380)
      const flap = (Math.sin(now / 55) + 1) / 2
      return { open: env * (0.3 + 0.45 * flap), wide: 0.25 * env, round: 0.15 * (1 - flap) * env }
    }
    const audio = audioRef.current
    if (!audio || audio.paused) return MOUTH_REST
    const tMs = audio.currentTime * 1000
    if (visemesRef.current.length > 0) return mouthAt(visemesRef.current, tMs)
    // No visemes (unexpected) — fall back to a gentle synthetic flap
    const v = ((Math.sin(tMs / 70) + 1) / 2) * 0.6
    return { open: v, wide: 0.2, round: 0 }
  }, [])

  useEffect(() => stop, [stop])

  return { speak, stop, state, activeKey, getMouth }
}
