import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, CheckCircle2, AlertTriangle } from "lucide-react"
import { getParentReport } from "@/lib/queries/analytics"
import { formatWeekLabel, addDays } from "@/lib/reports/dates"
import type { WeeklyStats } from "@/lib/reports/weekly"

export const metadata = { title: "Weekly Report" }
export const dynamic = "force-dynamic"

const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`)

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const report = await getParentReport(id).catch(() => null)
  if (!report) notFound()

  const stats = report.stats as unknown as WeeklyStats
  const [headline, ...rest] = report.summary.split(/(?<=[.!?])\s+/)

  return (
    <article className="max-w-3xl space-y-6">
      <Link href="/parent/reports" className="inline-flex items-center gap-1 text-sm font-semibold text-violet-600 hover:text-violet-700">
        <ArrowLeft className="h-4 w-4" /> All reports
      </Link>

      <header className="space-y-1">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          {report.student.name} · week of {formatWeekLabel(report.weekStart)} – {formatWeekLabel(addDays(report.weekStart, 6))}
        </p>
        <h1 className="text-2xl font-bold leading-snug text-slate-900">{headline}</h1>
      </header>

      {rest.length > 0 && <p className="text-base leading-relaxed text-slate-700">{rest.join(" ")}</p>}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Sessions" value={String(stats.sessions ?? 0)} />
        <Stat label="Minutes learning" value={String(stats.minutes ?? 0)} />
        <Stat label="Accuracy" value={pct(stats.accuracy)} hint={stats.graded?.total ? `${stats.graded.correct}/${stats.graded.total} questions` : undefined} />
        <Stat label="XP earned" value={String(stats.xpGained ?? 0)} />
      </dl>

      {(stats.strengths?.length > 0 || stats.needsWork?.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {stats.strengths?.length > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> Going well
              </p>
              <p className="text-sm text-emerald-900">{stats.strengths.join(", ")}</p>
            </div>
          )}
          {stats.needsWork?.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-amber-800">
                <AlertTriangle className="h-4 w-4" /> Worth more practice
              </p>
              <p className="text-sm text-amber-900">{stats.needsWork.join(", ")}</p>
            </div>
          )}
        </div>
      )}

      {stats.topics?.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold text-slate-800">Topics practised</h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-semibold">Topic</th>
                  <th className="px-4 py-2 font-semibold">Subject</th>
                  <th className="px-4 py-2 text-right font-semibold">Correct</th>
                  <th className="px-4 py-2 text-right font-semibold">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.topics.map((t) => (
                  <tr key={t.topic}>
                    <td className="px-4 py-2 font-medium text-slate-800">{t.topic}</td>
                    <td className="px-4 py-2 text-slate-500">{t.subject}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-slate-600">
                      {t.correct}/{t.total}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold tabular-nums text-slate-800">{pct(t.accuracy)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(stats.newInterests?.length > 0 || stats.reviewsDue > 0) && (
        <ul className="space-y-1 text-sm text-slate-600">
          {stats.newInterests?.length > 0 && <li>New interests spotted: {stats.newInterests.join(", ")}</li>}
          {stats.reviewsDue > 0 && <li>{stats.reviewsDue} topic(s) are due for a spaced-repetition review.</li>}
        </ul>
      )}
    </article>
  )
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</dd>
      {hint && <dd className="text-xs text-slate-500">{hint}</dd>}
    </div>
  )
}
