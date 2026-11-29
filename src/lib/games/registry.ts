/**
 * Game template registry: the single list of mini-games the AI tutor can launch.
 *
 * To add a game: add an entry here, add its component to `components/games/index.ts`.
 * The `launch_game` tool is built from the enabled entries (see `lib/ai/tools.ts`), so the
 * tutor discovers new games automatically. Admins switch templates on/off at /admin/games.
 *
 * Every template shares one item shape — { question, answer, distractors? } — so the AI
 * only has to learn how each game *interprets* those fields (`itemGuide`).
 */

export type GameTemplate = {
  id: string
  name: string
  /** Shown to the AI: what the game is good for, so it can pick the right one. */
  aiDescription: string
  /** Shown to the AI: how to fill `items` for this game. */
  itemGuide: string
  /** Shown to parents/admins. */
  summary: string
  minItems: number
  maxItems: number
  needsDistractors: boolean
}

export const GAME_TEMPLATES = [
  {
    id: "number-blaster",
    name: "Number Blaster",
    summary: "Questions fall from the sky — blast the right answer before they land.",
    aiDescription:
      "Fast arcade practice for quick-recall facts (times tables, number bonds, mental arithmetic). Best at Bloom level 1–2 for fluency.",
    itemGuide:
      "question: a short sum or fact (e.g. '7 × 8'); answer: the short answer (e.g. '56'); distractors: 2–3 plausible wrong answers.",
    minItems: 5,
    maxItems: 10,
    needsDistractors: true,
  },
  {
    id: "word-builder",
    name: "Word Builder",
    summary: "Unscramble letter tiles to build the word that matches the clue.",
    aiDescription:
      "Spelling and vocabulary: the child rebuilds a word from shuffled letters. Use for spelling patterns, key vocabulary, or science/maths terms.",
    itemGuide:
      "question: a child-friendly clue or definition; answer: ONE word, 3–10 letters, letters only (no spaces). No distractors needed.",
    minItems: 3,
    maxItems: 6,
    needsDistractors: false,
  },
  {
    id: "match-pairs",
    name: "Match Pairs",
    summary: "Tap a card on the left and its partner on the right to make a pair.",
    aiDescription:
      "Connect related ideas: word ↔ meaning, fraction ↔ decimal, shape ↔ property, synonym pairs. Good for Bloom level 1–2 consolidation.",
    itemGuide:
      "question: the left-hand card; answer: its matching right-hand card. Keep each under 25 characters and make every answer unique. No distractors needed.",
    minItems: 3,
    maxItems: 6,
    needsDistractors: false,
  },
  {
    id: "fill-the-gap",
    name: "Fill the Gap",
    summary: "Pick the missing word or number to complete each sentence.",
    aiDescription:
      "Cloze practice for grammar, punctuation, vocabulary in context, or missing numbers in a sequence/calculation. Good for Bloom level 2–3.",
    itemGuide:
      "question: a sentence containing exactly one '___' where the answer goes; answer: the missing word/number; distractors: 2–3 tempting wrong fills.",
    minItems: 3,
    maxItems: 8,
    needsDistractors: true,
  },
  {
    id: "sort-it",
    name: "Sort It",
    summary: "Put each item into the right group.",
    aiDescription:
      "Classification: odd/even, noun/verb/adjective, solid/liquid/gas, prime/not prime. Builds Bloom level 2–4 (understand, analyse).",
    itemGuide:
      "question: the thing to sort (e.g. 'quickly'); answer: its group name (e.g. 'adverb'). Use exactly 2 or 3 distinct group names across all items. No distractors needed.",
    minItems: 4,
    maxItems: 8,
    needsDistractors: false,
  },
  {
    id: "speed-quiz",
    name: "Speed Quiz",
    summary: "Beat the clock — answer as many as you can, with bonus points for speed.",
    aiDescription:
      "Timed multiple-choice round to finish a topic with energy, or to re-engage a child whose attention is dropping. Any Bloom level.",
    itemGuide:
      "question: a multiple-choice question; answer: the correct option; distractors: exactly 3 wrong options.",
    minItems: 4,
    maxItems: 8,
    needsDistractors: true,
  },
] as const satisfies readonly GameTemplate[]

export type GameTemplateId = (typeof GAME_TEMPLATES)[number]["id"]

export const GAME_TEMPLATE_IDS = GAME_TEMPLATES.map((g) => g.id) as [GameTemplateId, ...GameTemplateId[]]

export function getGameTemplate(id: string): GameTemplate | undefined {
  return GAME_TEMPLATES.find((g) => g.id === id)
}

export type GameItem = { question: string; answer: string; distractors?: string[] }

export type GameDefinition = {
  gameType: GameTemplateId
  title: string
  items: GameItem[]
  difficulty: "easy" | "medium" | "hard"
}

export type GameResult = {
  correct: number
  total: number
  durationMs: number
}
