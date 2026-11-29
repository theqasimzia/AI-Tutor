/**
 * Server-side learning engine: records graded practice and keeps TopicMastery,
 * spaced-repetition schedule and session difficulty in sync.
 * Callers must have already authorised access to `studentId`.
 */

import prisma from "@/lib/prisma"
import type { LearningEventType } from "@prisma/client"
import { GAME_TEMPLATES, type GameTemplate } from "@/lib/games/registry"
import { adjustDifficulty, isDifficulty, updateConfidence, type Difficulty } from "./difficulty"
import { qualityFromAccuracy, scheduleReview } from "./spaced-repetition"

export async function getEnabledGameTemplates(): Promise<GameTemplate[]> {
  const settings = await prisma.gameTemplateSetting.findMany()
  const disabled = new Set(settings.filter((s) => !s.enabled).map((s) => s.id))
  return GAME_TEMPLATES.filter((g) => !disabled.has(g.id))
}

export type RecordEventInput = {
  studentId: string
  sessionId?: string | null
  type: LearningEventType
  topic: string
  subject: string
  correct: number
  total: number
  bloomLevel?: number
  gameType?: string | null
  durationMs?: number | null
}

export async function recordLearningEvent(input: RecordEventInput) {
  const correct = Math.max(0, Math.min(input.correct, input.total))
  const total = Math.max(0, input.total)

  const session = input.sessionId
    ? await prisma.tutorSession.findUnique({
        where: { id: input.sessionId },
        select: { id: true, difficulty: true, studentId: true },
      })
    : null
  const sessionId = session && session.studentId === input.studentId ? session.id : null
  const currentDifficulty: Difficulty = isDifficulty(session?.difficulty) ? session.difficulty : "medium"

  await prisma.learningEvent.create({
    data: {
      studentId: input.studentId,
      sessionId,
      type: input.type,
      topic: input.topic,
      subject: input.subject,
      gameType: input.gameType ?? null,
      correct,
      total,
      bloomLevel: input.bloomLevel ?? 1,
      difficulty: currentDifficulty,
      durationMs: input.durationMs ?? null,
    },
  })

  // Mastery + spaced repetition
  const existing = await prisma.topicMastery.findUnique({
    where: { studentId_topic: { studentId: input.studentId, topic: input.topic } },
  })
  const srs = scheduleReview(
    existing ?? { easeFactor: 2.5, intervalDays: 0, repetitions: 0 },
    qualityFromAccuracy(correct, total)
  )
  const confidence = updateConfidence(existing?.confidence ?? 0, correct, total)

  await prisma.topicMastery.upsert({
    where: { studentId_topic: { studentId: input.studentId, topic: input.topic } },
    update: {
      attempts: { increment: total },
      correct: { increment: correct },
      confidence,
      lastPracticed: new Date(),
      ...srs,
    },
    create: {
      studentId: input.studentId,
      topic: input.topic,
      subject: input.subject,
      bloomLevel: input.bloomLevel ?? 1,
      attempts: total,
      correct,
      confidence,
      ...srs,
    },
  })

  // Adaptive difficulty from the latest attempts in this topic
  let difficulty = currentDifficulty
  if (sessionId) {
    const recent = await prisma.learningEvent.findMany({
      where: { studentId: input.studentId, topic: input.topic },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { correct: true, total: true },
    })
    difficulty = adjustDifficulty(currentDifficulty, recent)
    if (difficulty !== currentDifficulty) {
      await prisma.tutorSession.update({ where: { id: sessionId }, data: { difficulty } })
    }
  }

  return { difficulty, nextReviewAt: srs.nextReviewAt, confidence }
}

/** The tutor's own judgement via `update_mastery` — sets level/confidence, doesn't count attempts. */
export async function applyMasteryJudgement(
  studentId: string,
  args: { topic: string; subject: string; newBloomLevel: number; confidence: number }
) {
  await prisma.topicMastery.upsert({
    where: { studentId_topic: { studentId, topic: args.topic } },
    update: {
      bloomLevel: args.newBloomLevel,
      confidence: args.confidence,
      lastPracticed: new Date(),
    },
    create: {
      studentId,
      topic: args.topic,
      subject: args.subject,
      bloomLevel: args.newBloomLevel,
      confidence: args.confidence,
    },
  })
}

const MAX_INTERESTS = 10

/** Merge interests the tutor picked up in conversation; snapshots the new list for the timeline. */
export async function addDiscoveredInterests(studentId: string, discovered: string[]) {
  const student = await prisma.student.findUnique({ where: { id: studentId }, select: { interests: true } })
  if (!student) return
  const current = student.interests
  const fresh = discovered
    .map((i) => i.trim().toLowerCase())
    .filter((i) => i.length >= 2 && i.length <= 40 && !current.includes(i))
  if (fresh.length === 0) return
  const merged = [...current, ...new Set(fresh)].slice(-MAX_INTERESTS)
  await prisma.$transaction([
    prisma.student.update({ where: { id: studentId }, data: { interests: merged } }),
    prisma.interestSnapshot.create({ data: { studentId, interests: merged } }),
  ])
}

export async function getDueReviews(studentId: string, limit = 5, now = new Date()) {
  const due = await prisma.topicMastery.findMany({
    where: { studentId, nextReviewAt: { lte: now } },
    orderBy: { nextReviewAt: "asc" },
    take: limit,
    select: { topic: true, subject: true, nextReviewAt: true, confidence: true, bloomLevel: true },
  })
  if (due.length === 0) return []

  // Link topics back to lessons (topics are recorded with the lesson title)
  const lessons = await prisma.lesson.findMany({
    where: { title: { in: due.map((d) => d.topic) } },
    select: { id: true, title: true },
  })
  const byTitle = new Map(lessons.map((l) => [l.title, l.id]))
  return due.map((d) => ({ ...d, lessonId: byTitle.get(d.topic) ?? null }))
}

/** Accuracy over the session's graded events (null when nothing graded yet). */
export async function getSessionAccuracy(sessionId: string): Promise<number | null> {
  const agg = await prisma.learningEvent.aggregate({
    where: { sessionId },
    _sum: { correct: true, total: true },
  })
  const total = agg._sum.total ?? 0
  return total > 0 ? (agg._sum.correct ?? 0) / total : null
}
