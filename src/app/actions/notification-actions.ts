"use server"

import { z } from "zod"
import prisma from "@/lib/prisma"
import { requireSession, requireStudentAccess } from "@/lib/auth-guards"
import { rateLimit } from "@/lib/rate-limit"
import { startOfWeekUTC } from "@/lib/reports/dates"
import { generateWeeklyReport } from "@/lib/reports/weekly"

const cuid = z.string().regex(/^c[a-z0-9]{24,}$/i, "Invalid ID format")

export async function getMyNotifications(limit = 20) {
  const session = await requireSession()
  const take = Math.max(1, Math.min(50, Math.floor(limit)))
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take,
      select: { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true },
    }),
    prisma.notification.count({ where: { userId: session.user.id, readAt: null } }),
  ])
  return { items, unread }
}

export async function markNotificationRead(notificationId: string) {
  const session = await requireSession()
  const id = cuid.parse(notificationId)
  await prisma.notification.updateMany({
    where: { id, userId: session.user.id, readAt: null },
    data: { readAt: new Date() },
  })
  return { success: true }
}

export async function markAllNotificationsRead() {
  const session = await requireSession()
  await prisma.notification.updateMany({
    where: { userId: session.user.id, readAt: null },
    data: { readAt: new Date() },
  })
  return { success: true }
}

export async function getNotificationPrefs() {
  const session = await requireSession()
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { weeklyReports: true, sessionAlerts: true },
  })
  return user ?? { weeklyReports: true, sessionAlerts: true }
}

const prefsSchema = z.object({
  weeklyReports: z.boolean().optional(),
  sessionAlerts: z.boolean().optional(),
})

export async function updateNotificationPrefs(prefs: { weeklyReports?: boolean; sessionAlerts?: boolean }) {
  const session = await requireSession()
  const data = prefsSchema.parse(prefs)
  return prisma.user.update({
    where: { id: session.user.id },
    data,
    select: { weeklyReports: true, sessionAlerts: true },
  })
}

/** Build this week's report so far, on demand (rate-limited: it calls the LLM). */
export async function generateReportNow(studentId: string) {
  const id = cuid.parse(studentId)
  const session = await requireStudentAccess(id)
  const rl = rateLimit(`report:${session.user.id}:${id}`, { maxAttempts: 3, windowMs: 60 * 60 * 1000 })
  if (!rl.success) throw new Error("You've generated a few reports recently — please try again later.")

  const report = await generateWeeklyReport(id, startOfWeekUTC(new Date()))
  if (!report) return { reportId: null as string | null, message: "No learning activity yet this week." }
  return { reportId: report.id as string | null, message: "Report ready" }
}
