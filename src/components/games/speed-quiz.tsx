"use client"

import { Timer } from "lucide-react"
import { useEffect, useState } from "react"
import { answersMatch, shuffle } from "@/lib/games/sanitize"
import type { GameProps } from "./types"
import { GameShell, OptionButton } from "./game-shell"
import { useGameRound } from "./use-game-round"

const SECONDS_PER_ITEM = { easy: 15, medium: 11, hard: 8 } as const

/** Race the clock through multiple-choice questions; unanswered ones count as wrong. */
export function SpeedQuiz({ game, onComplete }: GameProps) {
  const total = game.items.length
  const budget = SECONDS_PER_ITEM[game.difficulty] * total
  const { idx, correct, feedback, answer, finish, done } = useGameRound(total, onComplete, 450)
  const [options] = useState(() => game.items.map((it) => shuffle([it.answer, ...(it.distractors ?? [])])))
  const [left, setLeft] = useState(budget)

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (left === 0 && !done.current) finish(correct)
  }, [left, correct, finish, done])

  const item = game.items[idx]
  const pct = (left / budget) * 100

  return (
    <GameShell
      title={game.title}
      templateName="Speed Quiz"
      progress={`${idx + 1}/${total}`}
      score={`Correct: ${correct}`}
      difficulty={game.difficulty}
      className="from-rose-500 to-pink-700"
      footer={
        <span className="flex items-center gap-1 font-bold tabular-nums text-white">
          <Timer className="h-3.5 w-3.5" /> {left}s
        </span>
      }
    >
      <div className="h-2 overflow-hidden rounded-full bg-white/20" aria-hidden>
        <div
          className={`h-full transition-[width] duration-1000 ease-linear ${pct < 25 ? "bg-yellow-300" : "bg-white"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="py-3 text-center text-lg font-bold" aria-live="polite">
        {item.question}
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options[idx].map((opt) => (
          <OptionButton
            key={opt}
            onClick={() => answer(answersMatch(opt, item.answer), opt)}
            disabled={!!feedback || left === 0}
            state={
              !feedback
                ? "idle"
                : answersMatch(opt, item.answer)
                  ? "correct"
                  : feedback.picked === opt
                    ? "wrong"
                    : "dim"
            }
          >
            {opt}
          </OptionButton>
        ))}
      </div>
    </GameShell>
  )
}
