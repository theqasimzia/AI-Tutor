"use client"

import type { ComponentType } from "react"
import { useMemo } from "react"
import type { GameDefinition, GameResult, GameTemplateId } from "@/lib/games/registry"
import { sanitizeGame } from "@/lib/games/sanitize"
import type { GameProps } from "./types"
import { NumberBlaster } from "./number-blaster"
import { WordBuilder } from "./word-builder"
import { MatchPairs } from "./match-pairs"
import { FillTheGap } from "./fill-the-gap"
import { SortIt } from "./sort-it"
import { SpeedQuiz } from "./speed-quiz"

/** Template id → component. Every id in the registry must have an entry (enforced by the type). */
export const GAME_COMPONENTS: Record<GameTemplateId, ComponentType<GameProps>> = {
  "number-blaster": NumberBlaster,
  "word-builder": WordBuilder,
  "match-pairs": MatchPairs,
  "fill-the-gap": FillTheGap,
  "sort-it": SortIt,
  "speed-quiz": SpeedQuiz,
}

/**
 * Render an AI-launched game. Content is sanitised first; if it's unusable the game is
 * skipped and reported as 0/0 so the tutor can carry on.
 */
export function GameRunner({
  game,
  onComplete,
}: {
  game: GameDefinition
  onComplete: (result: GameResult) => void
}) {
  const safe = useMemo(() => sanitizeGame(game), [game])

  if (!safe) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-5 text-center text-sm text-slate-600">
        <p>Oops — that game didn&apos;t load properly.</p>
        <button
          type="button"
          className="mt-3 rounded-full bg-violet-600 px-4 py-2 font-semibold text-white"
          onClick={() => onComplete({ correct: 0, total: 0, durationMs: 0 })}
        >
          Carry on with the lesson
        </button>
      </div>
    )
  }

  const Component = GAME_COMPONENTS[safe.gameType]
  return <Component game={safe} onComplete={onComplete} />
}
