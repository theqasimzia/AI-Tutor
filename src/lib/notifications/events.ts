/**
 * Parent notification triggers (in-app). Server-only; callers have already authorised.
 * Respects the parent's preferences on `User` (sessionAlerts / weeklyReports).
 */

import prisma from "@/lib/prisma"
import { NotificationType } from "@prisma/client"

/** Below this, a finished session also raises a "low engagement" heads-up. */
export const LOW_ENGAGEMENT_THRESHOLD = 40

export async function createNotification(data: {
  userId: string
  studentId?: string | null
  type: NotificationType
  title: string
  body: string
  link?: string | null
}) {
  return prisma.notification.create({
    data: {
      userId: data.userId,
      studentId: data.studentId ?? null,
      type: data.type,
      title: data.title.slice(0, 200),
      body: data.body.slice(0, 2000),
      link: data.link ?? null,
    },
  })
}

async function getPrefs(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { sessionAlerts: true, weeklyReports: true },
  })
}

export async function onSessionCompleted(e: {
  parentId: string
  studentId: string
  studentName: string
  topic: string
  score: number
  summary: string
  engagementScore?: number | null
}) {
  const prefs = await getPrefs(e.parentId)
  if (!prefs?.sessionAlerts) return

  const firstName = e.studentName.split(" ")[0]
  await createNotification({
    userId: e.parentId,
    studentId: e.studentId,
    type: NotificationType.SESSION_COMPLETE,
    title: `${firstName} finished “${e.topic}” — ${e.score}%`,
    body: e.summary,
    link: `/parent/children?child=${e.studentId}`,
  })

  if (e.engagementScore != null && e.engagementScore < LOW_ENGAGEMENT_THRESHOLD) {
    await createNotification({
      userId: e.parentId,
      studentId: e.studentId,
      type: NotificationType.LOW_ENGAGEMENT,
      title: `${firstName} seemed less engaged today`,
      body: `Replies were slower or shorter than usual during “${e.topic}”. A short break or a game-based session might help — the tutor will adapt automatically next time.`,
      link: `/parent/children?child=${e.studentId}`,
    })
  }
}

export async function onAchievementUnlocked(e: {
  parentId: string
  studentId: string
  studentName: string
  achievementTitle: string
}) {
  const prefs = await getPrefs(e.parentId)
  if (!prefs?.sessionAlerts) return
  await createNotification({
    userId: e.parentId,
    studentId: e.studentId,
    type: NotificationType.ACHIEVEMENT,
    title: `${e.studentName.split(" ")[0]} unlocked “${e.achievementTitle}”`,
    body: "A new badge has been added to their trophy cabinet.",
    link: `/parent/children?child=${e.studentId}`,
  })
}

export async function onWeeklyReportReady(e: {
  parentId: string
  studentId: string
  studentName: string
  reportId: string
  headline: string
}) {
  const prefs = await getPrefs(e.parentId)
  if (!prefs?.weeklyReports) return
  await createNotification({
    userId: e.parentId,
    studentId: e.studentId,
    type: NotificationType.WEEKLY_REPORT,
    title: `${e.studentName.split(" ")[0]}'s weekly report is ready`,
    body: e.headline,
    link: `/parent/reports/${e.reportId}`,
  })
}

/** One "reviews due" reminder per child per day at most. */
export async function onReviewsDue(e: {
  parentId: string
  studentId: string
  studentName: string
  topics: string[]
}) {
  if (e.topics.length === 0) return
  const prefs = await getPrefs(e.parentId)
  if (!prefs?.sessionAlerts) return

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const recent = await prisma.notification.findFirst({
    where: { userId: e.parentId, studentId: e.studentId, type: NotificationType.REVIEW_DUE, createdAt: { gte: since } },
    select: { id: true },
  })
  if (recent) return

  const list = e.topics.slice(0, 3).join(", ")
  await createNotification({
    userId: e.parentId,
    studentId: e.studentId,
    type: NotificationType.REVIEW_DUE,
    title: `Time for a quick review with ${e.studentName.split(" ")[0]}`,
    body: `${e.topics.length} topic${e.topics.length === 1 ? " is" : "s are"} due for spaced-repetition review: ${list}${e.topics.length > 3 ? "…" : ""}.`,
    link: `/parent/children?child=${e.studentId}`,
  })
}
