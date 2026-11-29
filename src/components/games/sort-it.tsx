"use client"

import { AnimatePresence, motion } from "framer-motion"
import { useState } from "react"
import { answersMatch, normaliseAnswer, shuffle } from "@/lib/games/sanitize"
import type { GameProps } from "./types"
import { GameShell, OptionButton } from "./game-shell"
import { useGameRound } from "./use-game-round"

/** One card at a time — send it to the right group. */
export function SortIt({ game, onComplete }: GameProps) {
  const [order] = useState(() => shuffle(game.items))
  const [groups] = useState(() => {
    const seen = new Map<string, string>()
    for (const it of game.items) {
      const k = normaliseAnswer(it.answer)
      if (!seen.has(k)) seen.set(k, it.answer)
    }
    return [...seen.values()]
  })
  const [sorted, setSorted] = useState<Record<string, string[]>>({})
  const { idx, correct, feedback, answer } = useGameRound(order.length, onComplete, 800)
  const item = order[idx]

  const choose = (group: string) => {
    const ok = answersMatch(group, item.answer)
    setSorted((s) => ({ ...s, [item.answer]: [...(s[item.answer] ?? []), item.question] }))
    answer(ok, group)
  }

  return (
    <GameShell
      title={game.title}
      templateName="Sort It"
      progress={`${idx + 1}/${order.length}`}
      score={`Sorted right: ${correct}`}
      difficulty={game.difficulty}
      className="from-amber-500 to-orange-600"
    >
      <div className="flex h-24 items-center justify-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={idx}
            initial={{ y: -20, opacity: 0, rotate: -3 }}
            animate={{ y: 0, opacity: 1, rotate: 0 }}
            exit={{ y: 30, opacity: 0, scale: 0.8 }}
            className={`rounded-2xl px-6 py-4 text-xl font-extrabold shadow-lg ${
              feedback ? (feedback.correct ? "bg-green-400" : "bg-rose-400") : "bg-white text-orange-600"
            }`}
            aria-live="polite"
          >
            {item.question}
          </motion.div>
        </AnimatePresence>
      </div>
      {feedback && !feedback.correct && (
        <p className="text-center text-sm font-semibold">It belongs in “{item.answer}”</p>
      )}
      <div className={`grid gap-2 ${groups.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {groups.map((g) => (
          <div key={g} className="space-y-1">
            <OptionButton
              onClick={() => choose(g)}
              disabled={!!feedback}
              state={!feedback ? "idle" : answersMatch(g, item.answer) ? "correct" : feedback.picked === g ? "wrong" : "dim"}
              className="w-full py-4 text-base capitalize"
            >
              {g}
            </OptionButton>
            <p className="min-h-4 truncate text-center text-[11px] text-white/70">
              {(sorted[g] ?? []).join(", ")}
            </p>
          </div>
        ))}
      </div>
    </GameShell>
  )
}
