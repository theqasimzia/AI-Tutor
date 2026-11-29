import { tool, zodSchema } from "ai"
import { z } from "zod"
import type { GameTemplate } from "@/lib/games/registry"

/**
 * Tutor tools. None have `execute`: the client renders quiz/game/end-of-session UI and
 * replies with `addToolOutput`; server-side effects run in the chat route's `onFinish`.
 * `launch_game` is generated from the enabled game templates so new games need no prompt edits.
 */

const generateQuiz = tool({
  description:
    "Generate a quiz question for the student based on the current topic and difficulty. Use this after explaining a concept to check understanding.",
  inputSchema: zodSchema(
    z.object({
      question: z.string().describe("The quiz question text"),
      options: z.array(z.string()).length(4).describe("Exactly 4 answer options"),
      correctIndex: z.number().min(0).max(3).describe("Index of the correct answer (0-3)"),
      hint: z.string().describe("A helpful hint if the student is stuck"),
      bloomLevel: z.number().min(1).max(6).describe("Bloom's Taxonomy level of this question"),
    })
  ),
})

const updateMastery = tool({
  description:
    "Record your judgement of the student's mastery of the current topic (Bloom level and confidence). Quiz and game results are recorded automatically — call this after a teaching cycle to move the Bloom level up or down.",
  inputSchema: zodSchema(
    z.object({
      topic: z.string().describe("The topic being assessed"),
      subject: z.string().describe("The subject (Mathematics, English, Science)"),
      correct: z.boolean().describe("Whether the student is now secure on this step"),
      newBloomLevel: z.number().min(1).max(6).describe("Updated Bloom's level for this topic"),
      confidence: z.number().min(0).max(1).describe("Confidence score 0-1"),
    })
  ),
})

const recordInterests = tool({
  description:
    "Save new interests the child mentions (hobbies, favourite things, things they're excited about) so future lessons can use them. Only call for genuine, specific interests.",
  inputSchema: zodSchema(
    z.object({
      interests: z
        .array(z.string().min(2).max(40))
        .min(1)
        .max(3)
        .describe("Short lowercase interest names, e.g. 'football', 'minecraft', 'space'"),
    })
  ),
})

const endSession = tool({
  description:
    "End the tutoring session. Call this when the lesson is complete or time is up. Provide a summary for the parent.",
  inputSchema: zodSchema(
    z.object({
      summary: z.string().describe("Brief summary of what was covered and how the student did"),
      topicsCovered: z.array(z.string()).describe("List of topics covered in this session"),
      score: z.number().min(0).max(100).describe("Overall performance score 0-100"),
      recommendation: z.string().describe("What the student should focus on next"),
    })
  ),
})

export function buildLaunchGameTool(games: readonly GameTemplate[]) {
  const ids = games.map((g) => g.id) as [string, ...string[]]
  const catalogue = games
    .map((g) => `- ${g.id} (${g.minItems}-${g.maxItems} items): ${g.aiDescription}\n  Items: ${g.itemGuide}`)
    .join("\n")

  return tool({
    description: `Launch an interactive mini-game for practice once the student has basic understanding (or to re-engage them). Pick the game that best fits the skill. Use the session's current difficulty.\nAvailable games:\n${catalogue}`,
    inputSchema: zodSchema(
      z.object({
        gameType: z.enum(ids).describe("Which game template to use"),
        title: z.string().describe("Fun display title for this round, themed on the student's interests"),
        items: z
          .array(
            z.object({
              question: z.string(),
              answer: z.string(),
              distractors: z.array(z.string()).optional(),
            })
          )
          .min(3)
          .max(10)
          .describe("Game content items — follow the chosen game's item guide"),
        difficulty: z.enum(["easy", "medium", "hard"]).describe("Difficulty level"),
      })
    ),
  })
}

export function buildTutorTools(enabledGames: readonly GameTemplate[]) {
  const base = {
    generate_quiz: generateQuiz,
    update_mastery: updateMastery,
    record_interests: recordInterests,
    end_session: endSession,
  }
  if (enabledGames.length === 0) return base
  return { ...base, launch_game: buildLaunchGameTool(enabledGames) }
}
