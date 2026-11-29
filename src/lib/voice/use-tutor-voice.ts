"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { MOUTH_REST, mouthAt, toSpeakableText, type MouthShape, type VisemeEvent } from "./visemes"

export type TutorVoiceState = "idle" | "loading" | "speaking"

type SpeechData = { audio: string; visemes: VisemeEvent[] }
type QueueItem = { text: string; fetched: Promise<SpeechData | null> }

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

function canUseBrowserSpeech() {
  return typeof window !== "undefined" && !!window.speechSynthesis
}

/**
 * Tutor speech through a single ordered playback queue.
 *
 * - `speak(text, key)` replaces whatever is playing (per-message "read aloud").
 * - `enqueue(chunk, key)` appends to the current utterance for `key` — used to stream a
 *   reply sentence-by-sentence while it is still being generated. Audio for each chunk is
 *   fetched as soon as it's queued, so later chunks are ready by the time they play.
 * - `getMouth()` gives the avatar the current viseme mouth pose every frame.
 *
 * Audio comes from `/api/tutor/speech` (Azure + visemes). If that fails (not configured,
 * bad key, offline) each chunk falls back to the browser's speechSynthesis, with the mouth
 * driven by word-boundary events.
 */
export function useTutorVoice({ voice }: { voice?: string } = {}) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const urlRef = useRef<string | null>(null)
  const visemesRef = useRef<VisemeEvent[]>([])
  const browserSpeechRef = useRef(false)
  const lastBoundaryRef = useRef(0)

  const requestIdRef = useRef(0)
  const queueRef = useRef<QueueItem[]>([])
  const queueKeyRef = useRef<string | null>(null)
  const pumpingRef = useRef<number | null>(null)

  const [state, setState] = useState<TutorVoiceState>("idle")
  const [activeKey, setActiveKey] = useState<string | null>(null)

  const releasePlayback = useCallback(() => {
    const audio = audioRef.current
    if (audio) {
      audio.onended = null
      audio.onerror = null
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
    queueRef.current = []
    queueKeyRef.current = null
    releasePlayback()
    setState("idle")
    setActiveKey(null)
  }, [releasePlayback])

  const fetchSpeech = useCallback(
    (text: string): Promise<SpeechData | null> =>
      fetch("/api/tutor/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice, visemes: true }),
      })
        .then((res) => (res.ok ? (res.json() as Promise<SpeechData>) : null))
        .catch(() => null),
    [voice]
  )

  /** Play one Azure chunk; resolves when it finishes (or fails to play). */
  const playAudio = useCallback(
    (data: SpeechData, requestId: number) =>
      new Promise<void>((resolve) => {
        releasePlayback()
        const url = URL.createObjectURL(base64ToBlob(data.audio, "audio/mpeg"))
        const audio = new Audio(url)
        urlRef.current = url
        audioRef.current = audio
        visemesRef.current = data.visemes ?? []
        audio.onended = () => resolve()
        audio.onerror = () => resolve()
        audio
          .play()
          .then(() => {
            if (requestId === requestIdRef.current) setState("speaking")
          })
          .catch(() => resolve()) // autoplay refused etc.
      }),
    [releasePlayback]
  )

  /** Speak one chunk with the browser voice; resolves when done. */
  const playBrowser = useCallback(
    (text: string, requestId: number) =>
      new Promise<void>((resolve) => {
        releasePlayback()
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
        utterance.onend = () => resolve()
        utterance.onerror = () => resolve()
        browserSpeechRef.current = true
        synth.speak(utterance)
      }),
    [releasePlayback]
  )

  /** Drain the queue in order for this request. Only one pump runs per request. */
  const pump = useCallback(
    async (requestId: number) => {
      if (pumpingRef.current === requestId) return
      pumpingRef.current = requestId
      while (requestId === requestIdRef.current && queueRef.current.length > 0) {
        const item = queueRef.current.shift()!
        setState((s) => (s === "idle" ? "loading" : s))
        const data = await item.fetched
        if (requestId !== requestIdRef.current) break
        if (data) await playAudio(data, requestId)
        else if (canUseBrowserSpeech()) await playBrowser(item.text, requestId)
      }
      if (pumpingRef.current === requestId) pumpingRef.current = null
      if (requestId === requestIdRef.current) {
        releasePlayback()
        setState("idle")
      }
    },
    [playAudio, playBrowser, releasePlayback]
  )

  /** Append a chunk to the utterance identified by `key` (starts a new one if the key changed). */
  const enqueue = useCallback(
    (text: string, key: string) => {
      const speakable = toSpeakableText(text).slice(0, 4000)
      if (!speakable) return null
      if (queueKeyRef.current !== key) {
        stop()
        queueKeyRef.current = key
        setActiveKey(key)
      }
      const item: QueueItem = { text: speakable, fetched: fetchSpeech(speakable) }
      queueRef.current.push(item)
      void pump(requestIdRef.current)
      return item
    },
    [stop, fetchSpeech, pump]
  )

  /**
   * Speak `text` now, replacing anything playing. Rejects only when neither Azure nor the
   * browser voice is available, so callers can tell the user.
   */
  const speak = useCallback(
    async (text: string, key = "speak") => {
      stop()
      const item = enqueue(text, key)
      if (!item) return
      const data = await item.fetched
      if (!data && !canUseBrowserSpeech()) {
        stop()
        throw new Error("Voice is unavailable right now")
      }
    },
    [stop, enqueue]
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

  return { speak, enqueue, stop, state, activeKey, getMouth }
}
