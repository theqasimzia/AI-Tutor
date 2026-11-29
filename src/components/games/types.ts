import type { GameDefinition, GameResult } from "@/lib/games/registry"

export type GameProps = {
  game: GameDefinition
  onComplete: (result: GameResult) => void
}
