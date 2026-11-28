"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"

// Minimal Web Speech API typings (not in lib.dom for all TS versions)
type SpeechRecognitionAlternativeLike = { transcript: string }
type SpeechRecognitionResultLike = {
  isFinal: boolean
  0: SpeechRecognitionAlternativeLike
}
type SpeechRecognitionEventLike = {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}
type SpeechRecognitionErrorEventLike = { error: string }
type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const noopSubscribe = () => () => {}

const ERROR_MESSAGES: Record<string, string> = {
  "not-allowed": "Microphone access was blocked. Allow it in your browser to talk to your tutor.",
  "service-not-allowed": "Speech recognition isn't allowed in this browser.",
  "audio-capture": "No microphone was found.",
  network: "Speech recognition needs an internet connection.",
}

/**
 * Single-utterance speech-to-text via the browser Web Speech API (en-GB).
 * `onFinal` fires once with the recognised phrase; `interim` shows live partial text.
 */
export function useSpeechRecognition({
  onFinal,
  onError,
  lang = "en-GB",
}: {
  onFinal: (text: string) => void
  onError?: (message: string) => void
  lang?: string
}) {
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => getRecognitionCtor() !== null,
    () => false
  )
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState("")
  const recRef = useRef<SpeechRecognitionLike | null>(null)
  const callbacksRef = useRef({ onFinal, onError })

  useEffect(() => {
    callbacksRef.current = { onFinal, onError }
  }, [onFinal, onError])

  const stop = useCallback(() => {
    recRef.current?.stop()
  }, [])

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor()
    if (!Ctor || recRef.current) return

    const rec = new Ctor()
    rec.lang = lang
    rec.continuous = false
    rec.interimResults = true
    rec.maxAlternatives = 1

    rec.onresult = (e) => {
      let finalText = ""
      let interimText = ""
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) finalText += r[0].transcript
        else interimText += r[0].transcript
      }
      setInterim(interimText)
      if (finalText.trim()) callbacksRef.current.onFinal(finalText.trim())
    }
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return
      callbacksRef.current.onError?.(ERROR_MESSAGES[e.error] ?? `Speech recognition error: ${e.error}`)
    }
    rec.onend = () => {
      recRef.current = null
      setListening(false)
      setInterim("")
    }

    recRef.current = rec
    try {
      rec.start()
      setListening(true)
    } catch {
      recRef.current = null
      setListening(false)
    }
  }, [lang])

  useEffect(() => () => recRef.current?.abort(), [])

  return { supported, listening, interim, start, stop }
}
