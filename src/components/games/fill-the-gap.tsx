"use client"

import { useState } from "react"
import { answersMatch, shuffle } from "@/lib/games/sanitize"
import type { GameProps } from "./types"
import { GameShell, OptionButton } from "./game-shell"
import { useGameRound } from "./use-game-round"

/** Choose the word/number that completes the sentence. */
export function FillTheGap({ game, onComplete }: GameProps) {
  const { idx, correct, feedback, answer } = useGameRound(game.items.length, onComplete, 1200)
  const [options] = useState(() =>
    game.items.map((it) => shuffle([it.answer, ...(it.distractors ?? [])]))
  )
  const item = game.items[idx]
  const [before, after] = splitGap(item.question)
  const fill = feedback ? item.answer : null

  return (
    <GameShell
      title={game.title}
      templateName="Fill the Gap"
      progress={`${idx + 1}/${game.items.length}`}
      score={`Score: ${correct}`}
      difficulty={game.difficulty}
      className="from-sky-500 to-blue-700"
    >
      <p className="rounded-xl bg-white/15 p-4 text-center text-lg font-semibold leading-relaxed" aria-live="polite">
        {before}
        <span
          className={`mx-1 inline-block min-w-16 rounded-md border-b-4 px-2 ${
            fill
              ? feedback?.correct
                ? "border-green-300 bg-green-400/80"
                : "border-amber-300 bg-amber-400/80"
              : "border-white/70"
          }`}
        >
          {fill ?? " "}
        </span>
        {after}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {options[idx].map((opt) => (
          <OptionButton
            key={opt}
            onClick={() => answer(answersMatch(opt, item.answer), opt)}
            disabled={!!feedback}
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

function splitGap(sentence: string): [string, string] {
  const i = sentence.indexOf("___")
  if (i === -1) return [sentence + " ", ""]
  return [sentence.slice(0, i), sentence.slice(i + 3)]
}
