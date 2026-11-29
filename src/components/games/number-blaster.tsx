"use client"

import { motion } from "framer-motion"
import { useState } from "react"
import { answersMatch, shuffle } from "@/lib/games/sanitize"
import type { GameProps } from "./types"
import { GameShell, OptionButton } from "./game-shell"
import { useGameRound } from "./use-game-round"

const FALL_SECONDS = { easy: 10, medium: 7.5, hard: 5.5 } as const

/** A question falls down the screen — tap the right answer before it lands. */
export function NumberBlaster({ game, onComplete }: GameProps) {
  const { idx, correct, feedback, answer } = useGameRound(game.items.length, onComplete)
  const [options] = useState(() =>
    game.items.map((it) => shuffle([it.answer, ...(it.distractors ?? [])]))
  )
  const item = game.items[idx]
  const fall = FALL_SECONDS[game.difficulty]

  return (
    <GameShell
      title={game.title}
      templateName="Number Blaster"
      progress={`${idx + 1}/${game.items.length}`}
      score={`Blasted: ${correct}`}
      difficulty={game.difficulty}
      className="from-slate-900 to-indigo-900"
    >
      <div className="relative h-56 overflow-hidden rounded-xl bg-gradient-to-b from-indigo-950 to-slate-900">
        {/* stars */}
        <div className="absolute inset-0 opacity-60 [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:28px_28px]" />
        {!feedback ? (
          <motion.div
            key={idx}
            initial={{ top: "-15%" }}
            animate={{ top: "82%" }}
            transition={{ duration: fall, ease: "linear" }}
            onAnimationComplete={() => answer(false)}
            className="absolute left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-br from-orange-400 to-rose-500 px-5 py-3 text-xl font-extrabold shadow-[0_0_24px_rgba(251,113,133,0.6)]"
          >
            {item.question}
          </motion.div>
        ) : (
          <motion.div
            key={`fx-${idx}`}
            initial={{ scale: 0.4, opacity: 1 }}
            animate={{ scale: 1.6, opacity: 0 }}
            transition={{ duration: 0.7 }}
            className="absolute inset-0 flex items-center justify-center text-4xl"
            aria-live="polite"
          >
            {feedback.correct ? "💥" : "🪨"}
          </motion.div>
        )}
        {feedback && !feedback.correct && (
          <p className="absolute bottom-2 left-0 right-0 text-center text-sm font-semibold text-rose-200">
            {item.question} = {item.answer}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
            className="text-base"
          >
            {opt}
          </OptionButton>
        ))}
      </div>
    </GameShell>
  )
}
