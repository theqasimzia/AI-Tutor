"use server"

import prisma from "@/lib/prisma"
import { LessonStatus } from "@prisma/client"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getStudentsByParentId } from "@/lib/queries/student"
import { onAchievementUnlocked } from "@/lib/notifications/events"
import { ACHIEVEMENT_TITLES } from "@/lib/achievements"
import {
  updateStudentProfileSchema,
  updateStudentAvatarSchema,
  startLessonSchema,
  completeLessonSchema,
  submitGameScoreSchema,
} from "@/lib/validations"

/** Create the achievement if new; notify the parent the first time only. */
async function unlockAchievement(studentId: string, achievementId: string) {
  const existing = await prisma.achievement.findUnique({
    where: { studentId_achievementId: { studentId, achievementId } },
    select: { id: true },
  })
  if (existing) return
  try {
    await prisma.achievement.create({ data: { studentId, achievementId } })
  } catch {
    return // created concurrently
  }
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { name: true, parentId: true },
  })
  if (student) {
    await onAchievementUnlocked({
      parentId: student.parentId,
      studentId,
      studentName: student.name,
      achievementTitle: ACHIEVEMENT_TITLES[achievementId] ?? achievementId,
    })
  }
}

async function requireParentOfStudent(studentId: string) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) throw new Error("Unauthorized")

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { parentId: true },
  })
  if (!student || student.parentId !== session.user.id) {
    throw new Error("Unauthorized: you are not the parent of this student")
  }
  return session
}

export async function getStudentsForParent(parentId: string) {
  return getStudentsByParentId(parentId)
}

export async function updateStudentProfile(
  studentId: string,
  data: { name?: string; avatar?: string }
) {
  const parsed = updateStudentProfileSchema.safeParse({ studentId, ...data })
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid input")

  await requireParentOfStudent(parsed.data.studentId)

  const { studentId: id, ...updateData } = parsed.data
  return prisma.student.update({
    where: { id },
    data: updateData,
  })
}

export async function updateStudentAvatar(studentId: string, avatarId: string) {
  const parsed = updateStudentAvatarSchema.safeParse({ studentId, avatarId })
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid input")

  await requireParentOfStudent(parsed.data.studentId)

  return prisma.student.update({
    where: { id: parsed.data.studentId },
    data: { avatar: parsed.data.avatarId },
    select: { id: true, avatar: true },
  })
}

export async function updateStudentInterests(
  studentId: string,
  interests: string[]
) {
  await requireParentOfStudent(studentId)

  if (interests.length > 10) throw new Error("Maximum 10 interests allowed")

  const cleaned = interests
    .map((i) => i.trim().toLowerCase())
    .filter((i) => i.length > 0 && i.length <= 50)

  const [updated] = await prisma.$transaction([
    prisma.student.update({
      where: { id: studentId },
      data: { interests: cleaned },
    }),
    prisma.interestSnapshot.create({ data: { studentId, interests: cleaned } }),
  ])
  return updated
}

export async function startLesson(studentId: string, lessonId: string) {
  const parsed = startLessonSchema.safeParse({ studentId, lessonId })
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid input")

  await requireParentOfStudent(parsed.data.studentId)

  return prisma.lessonProgress.upsert({
    where: { studentId_lessonId: { studentId: parsed.data.studentId, lessonId: parsed.data.lessonId } },
    update: { status: LessonStatus.IN_PROGRESS },
    create: { studentId: parsed.data.studentId, lessonId: parsed.data.lessonId, status: LessonStatus.IN_PROGRESS },
  })
}

export async function completeLesson(
  studentId: string,
  lessonId: string,
  score: number
) {
  const parsed = completeLessonSchema.safeParse({ studentId, lessonId, score })
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid input")

  await requireParentOfStudent(parsed.data.studentId)

  const xpAwarded = Math.round(parsed.data.score * 1.5)

  await prisma.lessonProgress.upsert({
    where: { studentId_lessonId: { studentId: parsed.data.studentId, lessonId: parsed.data.lessonId } },
    update: { status: LessonStatus.COMPLETED, score: parsed.data.score, completedAt: new Date() },
    create: {
      studentId: parsed.data.studentId,
      lessonId: parsed.data.lessonId,
      status: LessonStatus.COMPLETED,
      score: parsed.data.score,
      completedAt: new Date(),
    },
  })

  await prisma.student.update({
    where: { id: parsed.data.studentId },
    data: { xp: { increment: xpAwarded } },
  })

  const completedCount = await prisma.lessonProgress.count({
    where: { studentId: parsed.data.studentId, status: LessonStatus.COMPLETED },
  })

  if (completedCount >= 5) {
    await unlockAchievement(parsed.data.studentId, "quick-learner")
  }

  const perfectScore = parsed.data.score >= 100
  if (perfectScore) {
    await unlockAchievement(parsed.data.studentId, "sharpshooter")
  }

  const student = await prisma.student.findUnique({ where: { id: parsed.data.studentId } })
  if (student && student.xp >= 1000) {
    await unlockAchievement(parsed.data.studentId, "super-star")
  }

  return { xpAwarded }
}

export async function submitGameScore(
  studentId: string,
  gameId: string,
  score: number,
  xpEarned: number
) {
  const parsed = submitGameScoreSchema.safeParse({ studentId, gameId, score, xpEarned })
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid input")

  await requireParentOfStudent(parsed.data.studentId)

  await prisma.gameScore.create({
    data: {
      studentId: parsed.data.studentId,
      gameId: parsed.data.gameId,
      score: parsed.data.score,
      xpEarned: parsed.data.xpEarned,
    },
  })

  await prisma.student.update({
    where: { id: parsed.data.studentId },
    data: { xp: { increment: parsed.data.xpEarned } },
  })

  return { success: true }
}
