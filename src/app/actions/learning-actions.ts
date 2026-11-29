"use server"

import prisma from "@/lib/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { LearningEventType } from "@prisma/client"
import { recordLearningEvent } from "@/lib/learning/service"
import { recordGameResultSchema, recordQuizAnswerSchema } from "@/lib/validations"

/** XP per correct game item. */
const GAME_XP_PER_CORRECT = 5

/** Load a tutor session the signed-in parent owns, with the topic/subject it's about. */
async function requireOwnedSession(sessionId: string) {
  const auth = await getServerSession(authOptions)
  if (!auth?.user?.id) throw new Error("Unauthorized")

  const session = await prisma.tutorSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      studentId: true,
      topic: true,
      student: { select: { parentId: true } },
      lesson: { select: { title: true, module: { select: { subject: { select: { name: true } } } } } },
    },
  })
  if (!session || session.student.parentId !== auth.user.id) {
    throw new Error("Unauthorized")
  }
  return {
    sessionId: session.id,
    studentId: session.studentId,
    topic: session.lesson?.title ?? session.topic ?? "General revision",
    subject: session.lesson?.module.subject.name ?? "Mathematics",
  }
}

export async function recordQuizAnswer(
  sessionId: string,
  data: { correct: boolean; bloomLevel: number; durationMs?: number }
) {
  const parsed = recordQuizAnswerSchema.safeParse({ sessionId, ...data })
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid input")

  const ctx = await requireOwnedSession(parsed.data.sessionId)
  return recordLearningEvent({
    ...ctx,
    type: LearningEventType.QUIZ,
    correct: parsed.data.correct ? 1 : 0,
    total: 1,
    bloomLevel: parsed.data.bloomLevel,
    durationMs: parsed.data.durationMs,
  })
}

export async function recordGameResult(
  sessionId: string,
  data: { gameType: string; correct: number; total: number; durationMs?: number }
) {
  const parsed = recordGameResultSchema.safeParse({ sessionId, ...data })
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid input")
  const { gameType, total, durationMs } = parsed.data
  const correct = Math.min(parsed.data.correct, total)

  const ctx = await requireOwnedSession(parsed.data.sessionId)
  const result = await recordLearningEvent({
    ...ctx,
    type: LearningEventType.GAME,
    gameType,
    correct,
    total,
    durationMs,
  })

  const xpEarned = correct * GAME_XP_PER_CORRECT
  await prisma.$transaction([
    prisma.gameScore.create({
      data: { studentId: ctx.studentId, gameId: gameType, score: correct, xpEarned },
    }),
    prisma.student.update({
      where: { id: ctx.studentId },
      data: { xp: { increment: xpEarned } },
    }),
  ])

  return { ...result, xpEarned }
}
