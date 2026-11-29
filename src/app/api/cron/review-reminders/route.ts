import prisma from "@/lib/prisma"
import { isAuthorizedCron } from "@/lib/cron/auth"
import { onReviewsDue } from "@/lib/notifications/events"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"
export const maxDuration = 300

/** Daily: remind parents when a child has spaced-repetition reviews due (max one per child per day). */
export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) return new Response("Unauthorized", { status: 401 })

  const now = new Date()
  const due = await prisma.topicMastery.findMany({
    where: { nextReviewAt: { lte: now }, student: { parent: { sessionAlerts: true } } },
    select: {
      topic: true,
      student: { select: { id: true, name: true, parentId: true } },
    },
    orderBy: { nextReviewAt: "asc" },
    take: 5000,
  })

  const byStudent = new Map<string, { parentId: string; name: string; topics: string[] }>()
  for (const d of due) {
    const entry = byStudent.get(d.student.id) ?? { parentId: d.student.parentId, name: d.student.name, topics: [] }
    entry.topics.push(d.topic)
    byStudent.set(d.student.id, entry)
  }

  let notified = 0
  for (const [studentId, e] of byStudent) {
    try {
      await onReviewsDue({ parentId: e.parentId, studentId, studentName: e.name, topics: e.topics })
      notified++
    } catch (err) {
      logger.error("review reminder failed", { studentId, error: err instanceof Error ? err.message : String(err) })
    }
  }

  return Response.json({ students: byStudent.size, notified })
}
