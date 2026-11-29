"use client"

import { motion } from "framer-motion"
import { Delete, RotateCcw } from "lucide-react"
import { useState } from "react"
import { shuffle } from "@/lib/games/sanitize"
import type { GameItem } from "@/lib/games/registry"
import type { GameProps } from "./types"
import { GameShell } from "./game-shell"
import { useGameRound, type RoundFeedback } from "./use-game-round"

/** Rebuild the word from shuffled letter tiles; two tries per word. */
export function WordBuilder({ game, onComplete }: GameProps) {
  const { idx, correct, feedback, answer } = useGameRound(game.items.length, onComplete, 1300)

  return (
    <GameShell
      title={game.title}
      templateName="Word Builder"
      progress={`${idx + 1}/${game.items.length}`}
      score={`Words built: ${correct}`}
      difficulty={game.difficulty}
      className="from-fuchsia-500 to-purple-700"
    >
      <WordRound key={idx} item={game.items[idx]} feedback={feedback} onDone={answer} />
    </GameShell>
  )
}

function WordRound({
  item,
  feedback,
  onDone,
}: {
  item: GameItem
  feedback: RoundFeedback
  onDone: (correct: boolean) => void
}) {
  const target = item.answer.toUpperCase()
  const [tiles] = useState(() => {
    let s = shuffle(target.split(""))
    // Avoid handing over the answer already solved
    for (let i = 0; i < 5 && s.join("") === target && target.length > 1; i++) s = shuffle(s)
    return s
  })
  const [picked, setPicked] = useState<number[]>([])
  const [triesLeft, setTriesLeft] = useState(2)
  const [shake, setShake] = useState(0)

  const built = picked.map((i) => tiles[i]).join("")

  const pick = (i: number) => {
    if (feedback || picked.includes(i)) return
    const next = [...picked, i]
    setPicked(next)
    if (next.length === tiles.length) {
      const word = next.map((j) => tiles[j]).join("")
      if (word === target) onDone(true)
      else if (triesLeft > 1) {
        setTriesLeft(triesLeft - 1)
        setShake((s) => s + 1)
        setTimeout(() => setPicked([]), 450)
      } else onDone(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-white/15 p-3 text-center text-base font-medium">
        <span className="mr-1 text-xs font-bold uppercase tracking-wider text-white/70">Clue</span> {item.question}
      </p>

      <motion.div
        key={shake}
        animate={shake ? { x: [0, -8, 8, -6, 6, 0] } : undefined}
        className="flex min-h-14 flex-wrap justify-center gap-1.5"
        aria-live="polite"
      >
        {tiles.map((_, i) => {
          const ch = built[i]
          const reveal = feedback && !feedback.correct
          return (
            <span
              key={i}
              className={`flex h-11 w-9 items-center justify-center rounded-lg border-2 text-lg font-extrabold ${
                feedback?.correct
                  ? "border-green-300 bg-green-400"
                  : reveal
                    ? "border-amber-200 bg-amber-400/80"
                    : ch
                      ? "border-white bg-white text-purple-700"
                      : "border-white/40 border-dashed"
              }`}
            >
              {reveal ? target[i] : ch ?? ""}
            </span>
          )
        })}
      </motion.div>

      <div className="flex flex-wrap justify-center gap-2">
        {tiles.map((letter, i) => (
          <button
            key={i}
            type="button"
            onClick={() => pick(i)}
            disabled={!!feedback || picked.includes(i)}
            className="h-11 w-11 rounded-xl bg-white/25 text-lg font-extrabold transition-all hover:bg-white/35 active:scale-90 disabled:opacity-25"
          >
            {letter}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setPicked((p) => p.slice(0, -1))}
          disabled={!!feedback || picked.length === 0}
          className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 font-semibold disabled:opacity-40"
        >
          <Delete className="h-3.5 w-3.5" /> Undo
        </button>
        <button
          type="button"
          onClick={() => setPicked([])}
          disabled={!!feedback || picked.length === 0}
          className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 font-semibold disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Clear
        </button>
        <span className="text-white/70">{triesLeft === 2 ? "2 tries" : "Last try!"}</span>
      </div>
    </div>
  )
}
