"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { GameResult } from "@/lib/games/registry"

export type RoundFeedback = { correct: boolean; picked?: string } | null

/**
 * Shared state machine for "one item at a time" games: tracks the current item, score,
 * per-answer feedback pause, elapsed time, and reports a single GameResult at the end.
 */
export function useGameRound(
  total: number,
  onComplete: (result: GameResult) => void,
  feedbackMs = 900
) {
  const [idx, setIdx] = useState(0)
  const [correct, setCorrect] = useState(0)
  const [feedback, setFeedback] = useState<RoundFeedback>(null)
  const startRef = useRef(0)
  const doneRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onCompleteRef = useRef(onComplete)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    startRef.current = performance.now()
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const finish = useCallback(
    (finalCorrect: number) => {
      if (doneRef.current) return
      doneRef.current = true
      if (timerRef.current) clearTimeout(timerRef.current)
      onCompleteRef.current({
        correct: finalCorrect,
        total,
        durationMs: Math.round(performance.now() - startRef.current),
      })
    },
    [total]
  )

  const answer = useCallback(
    (isCorrect: boolean, picked?: string) => {
      if (feedback || doneRef.current) return
      const nextCorrect = correct + (isCorrect ? 1 : 0)
      setFeedback({ correct: isCorrect, picked })
      setCorrect(nextCorrect)
      timerRef.current = setTimeout(() => {
        setFeedback(null)
        if (idx + 1 < total) setIdx(idx + 1)
        else finish(nextCorrect)
      }, feedbackMs)
    },
    [feedback, correct, idx, total, feedbackMs, finish]
  )

  return { idx, correct, feedback, answer, finish, done: doneRef }
}
