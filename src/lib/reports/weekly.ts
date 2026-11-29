/**
 * AI-generated weekly progress reports for parents.
 * Server-only. `generateWeeklyReport` is idempotent per (student, weekStart).
 */

import { generateText } from "ai"
import { openai } from "@ai-sdk/openai"
import prisma from "@/lib/prisma"
import type { Prisma } from "@prisma/client"
import { AI_CONFIG } from "@/lib/ai/config"
import { addDays } from "./dates"
import { onWeeklyReportReady } from "@/lib/notifications/events"

export type TopicStat = { topic: string; subject: string; correct: number; total: number; accuracy: number }

export type WeeklyStats = {
  sessions: number
  minutes: number
  lessonsCompleted: number
  xpGained: number
  graded: { correct: number; total: number }
  accuracy: number | null
  topics: TopicStat[]
  strengths: string[]
  needsWork: string[]
  avgEngagement: number | null
  bloomLevels: { topic: string; bloomLevel: number }[]
  newInterests: string[]
  reviewsDue: number
}

const STRENGTH_ACCURACY = 0.8
const NEEDS_WORK_ACCURACY = 0.6
const MIN_ITEMS_FOR_VERDICT = 3

export async function collectWeeklyStats(studentId: string, weekStart: Date, weekEnd: Date): Promise<WeeklyStats> {
  const range = { gte: weekStart, lt: weekEnd }
  const [sessions, events, completed, gameXp, mastery, snapshots, priorSnapshot, reviewsDue] = await Promise.all([
    prisma.tutorSession.findMany({
      where: { studentId, startedAt: range },
      select: {
        startedAt: true,
        endedAt: true,
        xpAwarded: true,
        engagementScore: true,
        // Unfinished sessions: use the last message as the end time
        messages: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      },
    }),
    prisma.learningEvent.findMany({
      where: { studentId, createdAt: range },
      select: { topic: true, subject: true, correct: true, total: true },
    }),
    prisma.lessonProgress.count({ where: { studentId, status: "COMPLETED", completedAt: range } }),
    prisma.gameScore.aggregate({ where: { studentId, playedAt: range }, _sum: { xpEarned: true } }),
    prisma.topicMastery.findMany({
      where: { studentId, lastPracticed: range },
      select: { topic: true, bloomLevel: true },
      orderBy: { bloomLevel: "desc" },
      take: 8,
    }),
    prisma.interestSnapshot.findMany({
      where: { studentId, createdAt: range },
      orderBy: { createdAt: "asc" },
      select: { interests: true },
    }),
    prisma.interestSnapshot.findFirst({
      where: { studentId, createdAt: { lt: weekStart } },
      orderBy: { createdAt: "desc" },
      select: { interests: true },
    }),
    prisma.topicMastery.count({ where: { studentId, nextReviewAt: { lte: weekEnd } } }),
  ])

  const minutes = sessions.reduce((sum, s) => {
    const end = s.endedAt ?? s.messages[0]?.createdAt ?? s.startedAt
    const mins = Math.max(0, (end.getTime() - s.startedAt.getTime()) / 60_000)
    return sum + Math.min(mins, AI_CONFIG.maxSessionMinutes + 10)
  }, 0)

  const byTopic = new Map<string, TopicStat>()
  let correct = 0
  let total = 0
  for (const e of events) {
    correct += e.correct
    total += e.total
    const t = byTopic.get(e.topic) ?? { topic: e.topic, subject: e.subject, correct: 0, total: 0, accuracy: 0 }
    t.correct += e.correct
    t.total += e.total
    byTopic.set(e.topic, t)
  }
  const topics = [...byTopic.values()]
    .map((t) => ({ ...t, accuracy: t.total ? t.correct / t.total : 0 }))
    .sort((a, b) => b.total - a.total)

  const engagementScores = sessions.map((s) => s.engagementScore).filter((v): v is number => v != null)
  const before = new Set(priorSnapshot?.interests ?? [])
  const latest = snapshots.at(-1)?.interests ?? []
  const newInterests = latest.filter((i) => !before.has(i))

  return {
    sessions: sessions.length,
    minutes: Math.round(minutes),
    lessonsCompleted: completed,
    xpGained: sessions.reduce((s, x) => s + x.xpAwarded, 0) + (gameXp._sum.xpEarned ?? 0),
    graded: { correct, total },
    accuracy: total ? correct / total : null,
    topics,
    strengths: topics
      .filter((t) => t.total >= MIN_ITEMS_FOR_VERDICT && t.accuracy >= STRENGTH_ACCURACY)
      .slice(0, 3)
      .map((t) => t.topic),
    needsWork: topics
      .filter((t) => t.total >= MIN_ITEMS_FOR_VERDICT && t.accuracy < NEEDS_WORK_ACCURACY)
      .slice(0, 3)
      .map((t) => t.topic),
    avgEngagement: engagementScores.length
      ? Math.round(engagementScores.reduce((a, b) => a + b, 0) / engagementScores.length)
      : null,
    bloomLevels: mastery,
    newInterests,
    reviewsDue,
  }
}

export function hasActivity(stats: WeeklyStats) {
  return stats.sessions > 0 || stats.graded.total > 0 || stats.lessonsCompleted > 0
}

const pct = (v: number | null) => (v == null ? "n/a" : `${Math.round(v * 100)}%`)

/** Plain-language fallback when the AI isn't available. */
export function templateNarrative(name: string, s: WeeklyStats): string {
  const parts = [
    `${name} completed ${s.sessions} tutoring session${s.sessions === 1 ? "" : "s"} this week (about ${s.minutes} minutes) and finished ${s.lessonsCompleted} lesson${s.lessonsCompleted === 1 ? "" : "s"}.`,
  ]
  if (s.graded.total) parts.push(`They answered ${s.graded.correct} of ${s.graded.total} practice questions correctly (${pct(s.accuracy)}).`)
  if (s.strengths.length) parts.push(`Going well: ${s.strengths.join(", ")}.`)
  if (s.needsWork.length) parts.push(`Worth more practice: ${s.needsWork.join(", ")}.`)
  if (s.reviewsDue) parts.push(`${s.reviewsDue} topic${s.reviewsDue === 1 ? " is" : "s are"} due for a quick review.`)
  parts.push("A few minutes chatting about what they learned helps it stick.")
  return parts.join(" ")
}

async function aiNarrative(name: string, grade: string, interests: string[], s: WeeklyStats): Promise<string | null> {
  if (!process.env.OPENAI_API_KEY) return null
  try {
    const { text } = await generateText({
      model: openai(AI_CONFIG.models.fast),
      system:
        "You write short weekly progress reports for UK parents about their child's sessions with an AI maths/English tutor. Warm, specific, honest, plain British English. No markdown, no headings, no bullet points. 110-170 words. Start with a one-sentence headline. Mention strengths and anything needing practice using the topic names given. Finish with ONE concrete, fun 5-minute activity the parent can do at home, using the child's interests if known. Never invent numbers that aren't in the data.",
      prompt: `Child: ${name} (${grade}). Interests: ${interests.join(", ") || "unknown"}.\nThis week's data (JSON): ${JSON.stringify(s)}`,
      maxOutputTokens: 400,
    })
    return text.trim() || null
  } catch {
    return null
  }
}

/**
 * Build (or rebuild) the report for one child and week. Returns null when there was no
 * activity. `notify` sends the parent an in-app notification for newly created reports.
 */
export async function generateWeeklyReport(studentId: string, weekStart: Date, opts: { notify?: boolean } = {}) {
  const weekEnd = addDays(weekStart, 7)
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true, name: true, grade: true, interests: true, parentId: true },
  })
  if (!student) return null

  const stats = await collectWeeklyStats(studentId, weekStart, weekEnd)
  if (!hasActivity(stats)) return null

  const firstName = student.name.split(" ")[0]
  const summary =
    (await aiNarrative(firstName, student.grade ?? "primary school", student.interests, stats)) ??
    templateNarrative(firstName, stats)

  const existing = await prisma.parentReport.findUnique({
    where: { studentId_weekStart: { studentId, weekStart } },
    select: { id: true },
  })
  const report = await prisma.parentReport.upsert({
    where: { studentId_weekStart: { studentId, weekStart } },
    update: { summary, stats: stats as unknown as Prisma.InputJsonValue, weekEnd },
    create: { studentId, weekStart, weekEnd, summary, stats: stats as unknown as Prisma.InputJsonValue },
  })

  if (opts.notify && !existing) {
    await onWeeklyReportReady({
      parentId: student.parentId,
      studentId,
      studentName: student.name,
      reportId: report.id,
      headline: summary.split(/(?<=[.!?])\s/)[0] ?? summary,
    })
  }
  return report
}
