import prisma from "@/lib/prisma"
import { isAuthorizedCron } from "@/lib/cron/auth"
import { previousWeek } from "@/lib/reports/dates"
import { generateWeeklyReport } from "@/lib/reports/weekly"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"
export const maxDuration = 300

/** Weekly (Monday morning): build last week's report for every child of opted-in parents. */
export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) return new Response("Unauthorized", { status: 401 })

  const { weekStart } = previousWeek(new Date())
  const students = await prisma.student.findMany({
    where: { parent: { weeklyReports: true } },
    select: { id: true },
  })

  let created = 0
  let skipped = 0
  let failed = 0
  for (const s of students) {
    try {
      const report = await generateWeeklyReport(s.id, weekStart, { notify: true })
      if (report) created++
      else skipped++
    } catch (e) {
      failed++
      logger.error("weekly report failed", { studentId: s.id, error: e instanceof Error ? e.message : String(e) })
    }
  }

  return Response.json({ weekStart, students: students.length, created, skipped, failed })
}
