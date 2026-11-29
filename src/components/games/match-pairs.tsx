"use client"

import { useEffect, useRef, useState } from "react"
import { answersMatch, shuffle } from "@/lib/games/sanitize"
import type { GameProps } from "./types"
import { GameShell, OptionButton } from "./game-shell"

/**
 * Tap a left card then its partner on the right. A pair counts as correct only if it was
 * matched without a wrong guess involving that left card.
 */
export function MatchPairs({ game, onComplete }: GameProps) {
  const total = game.items.length
  const [right] = useState(() => shuffle(game.items.map((it, i) => ({ text: it.answer, owner: i }))))
  const [selected, setSelected] = useState<number | null>(null)
  const [matched, setMatched] = useState<Set<number>>(() => new Set())
  const [missed, setMissed] = useState<Set<number>>(() => new Set())
  const [flash, setFlash] = useState<{ left: number; right: number } | null>(null)
  const startRef = useRef(0)
  const doneRef = useRef(false)

  useEffect(() => {
    startRef.current = performance.now()
  }, [])

  useEffect(() => {
    if (matched.size === total && !doneRef.current) {
      doneRef.current = true
      const t = setTimeout(
        () =>
          onComplete({
            correct: total - missed.size,
            total,
            durationMs: Math.round(performance.now() - startRef.current),
          }),
        700
      )
      return () => clearTimeout(t)
    }
  }, [matched, missed, total, onComplete])

  const pickRight = (ri: number) => {
    if (selected === null || flash) return
    const card = right[ri]
    if (matched.has(card.owner)) return
    if (card.owner === selected || answersMatch(card.text, game.items[selected].answer)) {
      setMatched((m) => new Set(m).add(selected))
      setSelected(null)
    } else {
      setMissed((m) => new Set(m).add(selected))
      setFlash({ left: selected, right: ri })
      setTimeout(() => {
        setFlash(null)
        setSelected(null)
      }, 600)
    }
  }

  return (
    <GameShell
      title={game.title}
      templateName="Match Pairs"
      progress={`${matched.size}/${total}`}
      score={missed.size ? `Slips: ${missed.size}` : "No slips yet!"}
      difficulty={game.difficulty}
      className="from-teal-500 to-emerald-700"
    >
      <p className="text-center text-sm text-white/80">
        {selected === null ? "Tap a card on the left…" : "…now tap its partner on the right"}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          {game.items.map((it, i) => (
            <OptionButton
              key={i}
              onClick={() => !matched.has(i) && !flash && setSelected(i)}
              disabled={matched.has(i)}
              state={
                matched.has(i) ? "correct" : flash?.left === i ? "wrong" : selected === i ? "selected" : "idle"
              }
              className="w-full text-left"
            >
              {it.question}
            </OptionButton>
          ))}
        </div>
        <div className="space-y-2">
          {right.map((card, ri) => (
            <OptionButton
              key={ri}
              onClick={() => pickRight(ri)}
              disabled={matched.has(card.owner) || selected === null}
              state={matched.has(card.owner) ? "correct" : flash?.right === ri ? "wrong" : "idle"}
              className="w-full text-left"
            >
              {card.text}
            </OptionButton>
          ))}
        </div>
      </div>
    </GameShell>
  )
}
