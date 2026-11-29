"use server"

import prisma from "@/lib/prisma"
import { requireStudentAccess } from "@/lib/auth-guards"
import { addDays, recentWeekStarts } from "@/lib/reports/dates"

const HEATMAP_WEEKS = 6
const HEATMAP_TOPICS = 8

export type HeatCell = { correct: number; total: number } | null

/** Everything the parent's per-child analytics view needs, in one round trip. */
export async function getChildAnalytics(studentId: string) {
  await requireStudentAccess(studentId)

  const now = new Date()
  const weeks = recentWeekStarts(now, HEATMAP_WEEKS)
  const since = weeks[0]

  const [mastery, events, snapshots, student, sessions, reports] = await Promise.all([
    prisma.topicMastery.findMany({
      where: { studentId },
      orderBy: [{ subject: "asc" }, { topic: "asc" }],
      select: {
        topic: true,
        subject: true,
        bloomLevel: true,
        confidence: true,
        attempts: true,
        correct: true,
        nextReviewAt: true,
        lastPracticed: true,
      },
    }),
    prisma.learningEvent.findMany({
      where: { studentId, createdAt: { gte: since } },
      select: { topic: true, subject: true, correct: true, total: true, createdAt: true },
    }),
    prisma.interestSnapshot.findMany({
      where: { studentId },
      orderBy: { createdAt: "asc" },
      select: { interests: true, createdAt: true },
      take: 50,
    }),
    prisma.student.findUnique({ where: { id: studentId }, select: { interests: true, createdAt: true } }),
    prisma.tutorSession.findMany({
      where: { studentId },
      orderBy: { startedAt: "desc" },
      take: 8,
      select: {
        id: true,
        startedAt: true,
        endedAt: true,
        score: true,
        engagementScore: true,
        summary: true,
        difficulty: true,
        topic: true,
        lesson: { select: { title: true } },
      },
    }),
    prisma.parentReport.findMany({
      where: { studentId },
      orderBy: { weekStart: "desc" },
      take: 12,
      select: { id: true, weekStart: true, weekEnd: true, summary: true },
    }),
  ])

  // --- Strength/weakness heatmap: topic × week accuracy ---
  const weekIndex = (d: Date) => {
    for (let i = weeks.length - 1; i >= 0; i--) if (d >= weeks[i]) return i
    return -1
  }
  const rows = new Map<string, { topic: string; subject: string; cells: HeatCell[]; total: number }>()
  for (const e of events) {
    const wi = weekIndex(e.createdAt)
    if (wi < 0) continue
    const row = rows.get(e.topic) ?? {
      topic: e.topic,
      subject: e.subject,
      cells: Array<HeatCell>(weeks.length).fill(null),
      total: 0,
    }
    const cell = row.cells[wi] ?? { correct: 0, total: 0 }
    cell.correct += e.correct
    cell.total += e.total
    row.cells[wi] = cell
    row.total += e.total
    rows.set(e.topic, row)
  }
  const heatmap = {
    weeks: weeks.map((w) => ({ start: w, end: addDays(w, 7) })),
    rows: [...rows.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, HEATMAP_TOPICS)
      .map(({ topic, subject, cells }) => ({ topic, subject, cells })),
  }

  // --- Interest evolution timeline (newest first) ---
  const timeline: { at: Date; interests: string[]; added: string[]; removed: string[] }[] = []
  let previous: string[] = []
  for (const s of snapshots) {
    const added = s.interests.filter((i) => !previous.includes(i))
    const removed = previous.filter((i) => !s.interests.includes(i))
    if (added.length || removed.length) timeline.push({ at: s.createdAt, interests: s.interests, added, removed })
    previous = s.interests
  }
  timeline.reverse()

  return {
    mastery: mastery.map((m) => ({
      ...m,
      accuracy: m.attempts ? m.correct / m.attempts : null,
      reviewDue: !!m.nextReviewAt && m.nextReviewAt <= now,
    })),
    heatmap,
    interests: { current: student?.interests ?? [], timeline },
    sessions: sessions.map((s) => ({
      id: s.id,
      title: s.lesson?.title ?? s.topic ?? "Free practice",
      startedAt: s.startedAt,
      minutes: s.endedAt ? Math.max(1, Math.round((s.endedAt.getTime() - s.startedAt.getTime()) / 60_000)) : null,
      score: s.score,
      engagementScore: s.engagementScore,
      summary: s.summary,
      difficulty: s.difficulty,
    })),
    reports,
  }
}

export async function getParentReport(reportId: string) {
  const report = await prisma.parentReport.findUnique({
    where: { id: reportId },
    include: { student: { select: { id: true, name: true, grade: true } } },
  })
  if (!report) return null
  await requireStudentAccess(report.studentId)
  return report
}
