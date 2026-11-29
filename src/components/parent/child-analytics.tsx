"use client"

import { useEffect, useState } from "react"
import { Brain, Clock, Sparkles, TrendingUp } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getChildAnalytics } from "@/lib/queries/analytics"
import { formatWeekLabel } from "@/lib/reports/dates"

type Analytics = Awaited<ReturnType<typeof getChildAnalytics>>

const BLOOM_NAMES = ["Remember", "Understand", "Apply", "Analyse", "Evaluate", "Create"]

/**
 * Sequential blue ramp (light → dark = low → high accuracy), from the dataviz reference
 * palette. Text flips to white on the darker steps for contrast.
 */
const HEAT_STEPS = [
  { min: 0, bg: "#cce3fd", fg: "#0e3d7e" },
  { min: 0.4, bg: "#9dc8f7", fg: "#0e3d7e" },
  { min: 0.6, bg: "#519ced", fg: "#0b1f40" },
  { min: 0.75, bg: "#2370cd", fg: "#ffffff" },
  { min: 0.9, bg: "#0f4a96", fg: "#ffffff" },
]

function heatStep(acc: number) {
  let step = HEAT_STEPS[0]
  for (const s of HEAT_STEPS) if (acc >= s.min) step = s
  return step
}

export function ChildAnalytics({ studentId }: { studentId: string }) {
  const [state, setState] = useState<{ id: string; data: Analytics | null; error?: boolean } | null>(null)

  useEffect(() => {
    let cancelled = false
    getChildAnalytics(studentId)
      .then((data) => !cancelled && setState({ id: studentId, data }))
      .catch(() => !cancelled && setState({ id: studentId, data: null, error: true }))
    return () => {
      cancelled = true
    }
  }, [studentId])

  if (!state || state.id !== studentId) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
  }
  if (!state.data) {
    return <p className="text-sm text-slate-500">Couldn&apos;t load learning analytics right now.</p>
  }

  return <ChildAnalyticsView data={state.data} />
}

export type { Analytics as ChildAnalyticsData }

export function ChildAnalyticsView({ data }: { data: Analytics }) {
  const { mastery, heatmap, interests, sessions } = data

  return (
    <div className="space-y-8">
      <BloomProgress mastery={mastery} />
      <Heatmap heatmap={heatmap} />
      <div className="grid gap-8 lg:grid-cols-2">
        <RecentSessions sessions={sessions} />
        <InterestTimeline interests={interests} />
      </div>
    </div>
  )
}

function BloomProgress({ mastery }: { mastery: Analytics["mastery"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-violet-500" /> Thinking skills by topic
        </CardTitle>
        <CardDescription>
          Bloom&apos;s Taxonomy level reached in each topic — from remembering facts (1) up to creating
          their own problems (6).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {mastery.length === 0 ? (
          <p className="text-sm text-slate-500">Topics appear here after the first tutoring session.</p>
        ) : (
          <ul className="space-y-3">
            {mastery.map((m) => (
              <li key={m.topic} className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[minmax(0,14rem)_1fr] sm:gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800" title={m.topic}>
                    {m.topic}
                  </p>
                  <p className="flex items-center gap-1 text-xs text-slate-500">
                    {m.subject}
                    {m.reviewDue && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1 font-semibold text-amber-700">
                        <Brain className="h-3 w-3" /> review due
                      </span>
                    )}
                  </p>
                </div>
                <div
                  className="flex items-center gap-2"
                  title={`Level ${m.bloomLevel} of 6 · ${BLOOM_NAMES[m.bloomLevel - 1]}${m.accuracy != null ? ` · ${Math.round(m.accuracy * 100)}% accuracy over ${m.attempts} questions` : ""}`}
                >
                  <div
                    className="grid flex-1 grid-cols-6 gap-[2px]"
                    role="img"
                    aria-label={`Level ${m.bloomLevel} of 6, ${BLOOM_NAMES[m.bloomLevel - 1]}`}
                  >
                    {BLOOM_NAMES.map((_, i) => (
                      <span
                        key={i}
                        className={`h-3 ${i === 0 ? "rounded-l" : ""} ${i === 5 ? "rounded-r" : ""}`}
                        style={{ backgroundColor: i < m.bloomLevel ? "#2370cd" : "#e5e7eb" }}
                      />
                    ))}
                  </div>
                  <span className="w-24 shrink-0 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">{m.bloomLevel}</span> · {BLOOM_NAMES[m.bloomLevel - 1]}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function Heatmap({ heatmap }: { heatmap: Analytics["heatmap"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Strengths &amp; weaknesses</CardTitle>
        <CardDescription>
          Accuracy on quizzes and games, by topic and week. Darker = more answers right. Blank = not
          practised that week.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {heatmap.rows.length === 0 ? (
          <p className="text-sm text-slate-500">No quiz or game results in the last six weeks yet.</p>
        ) : (
          <>
            {/* inline-size containment: the table scrolls instead of widening the page */}
            <div className="overflow-x-auto [contain:inline-size]">
              <table className="w-full min-w-[32rem] border-separate border-spacing-[2px] text-xs">
                <caption className="sr-only">Accuracy by topic and week</caption>
                <thead>
                  <tr>
                    <th scope="col" className="px-2 py-1 text-left font-semibold text-slate-500">
                      Topic
                    </th>
                    {heatmap.weeks.map((w) => (
                      <th key={String(w.start)} scope="col" className="px-1 py-1 text-center font-medium text-slate-500">
                        {formatWeekLabel(new Date(w.start))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {heatmap.rows.map((row) => (
                    <tr key={row.topic}>
                      <th scope="row" className="max-w-[12rem] truncate px-2 py-1 text-left font-medium text-slate-700" title={row.topic}>
                        {row.topic}
                      </th>
                      {row.cells.map((c, i) => {
                        if (!c || c.total === 0) {
                          return (
                            <td key={i} className="h-9 rounded bg-slate-50 text-center text-slate-300">
                              <span aria-label="not practised">·</span>
                            </td>
                          )
                        }
                        const acc = c.correct / c.total
                        const step = heatStep(acc)
                        return (
                          <td
                            key={i}
                            className="h-9 rounded text-center font-semibold tabular-nums"
                            style={{ backgroundColor: step.bg, color: step.fg }}
                            title={`${row.topic} · week of ${formatWeekLabel(new Date(heatmap.weeks[i].start))}: ${c.correct}/${c.total} correct`}
                          >
                            {Math.round(acc * 100)}%
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500" aria-hidden>
              <span>Fewer right</span>
              {HEAT_STEPS.map((s) => (
                <span key={s.min} className="h-3 w-6 rounded-sm" style={{ backgroundColor: s.bg }} />
              ))}
              <span>More right</span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function engagementLabel(score: number | null) {
  if (score == null) return null
  if (score >= 70) return { text: "Engaged", cls: "bg-emerald-100 text-emerald-800" }
  if (score >= 40) return { text: "Steady", cls: "bg-slate-100 text-slate-700" }
  return { text: "Low energy", cls: "bg-amber-100 text-amber-800" }
}

function RecentSessions({ sessions }: { sessions: Analytics["sessions"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-violet-500" /> Recent tutoring sessions
        </CardTitle>
      </CardHeader>
      <CardContent>
        {sessions.length === 0 ? (
          <p className="text-sm text-slate-500">No sessions yet.</p>
        ) : (
          <ul className="space-y-4">
            {sessions.map((s) => {
              const eng = engagementLabel(s.engagementScore)
              return (
                <li key={s.id} className="space-y-1 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-slate-800">{s.title}</p>
                    <div className="flex items-center gap-1.5 text-xs">
                      {eng && <span className={`rounded-full px-2 py-0.5 font-semibold ${eng.cls}`}>{eng.text}</span>}
                      {s.score != null && (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 font-semibold text-violet-800">{s.score}%</span>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">
                    {new Date(s.startedAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
                    {s.minutes ? ` · ${s.minutes} min` : " · unfinished"}
                    {` · ${s.difficulty} level`}
                  </p>
                  {s.summary && <p className="text-sm text-slate-600">{s.summary}</p>}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function InterestTimeline({ interests }: { interests: Analytics["interests"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-violet-500" /> Interests over time
        </CardTitle>
        <CardDescription>The tutor uses these to make examples personal.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {interests.current.length === 0 ? (
            <span className="text-sm text-slate-500">None set yet.</span>
          ) : (
            interests.current.map((i) => (
              <span key={i} className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold capitalize text-violet-800">
                {i}
              </span>
            ))
          )}
        </div>
        {interests.timeline.length > 0 && (
          <ol className="relative space-y-3 border-l border-slate-200 pl-4">
            {interests.timeline.map((t) => (
              <li key={String(t.at)} className="text-sm">
                <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-violet-400" />
                <p className="text-xs text-slate-400">
                  {new Date(t.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </p>
                <p className="text-slate-700">
                  {t.added.length > 0 && (
                    <>
                      <span className="font-semibold text-emerald-700">+ </span>
                      {t.added.join(", ")}
                    </>
                  )}
                  {t.added.length > 0 && t.removed.length > 0 && <span className="text-slate-300"> · </span>}
                  {t.removed.length > 0 && (
                    <span className="text-slate-400 line-through">{t.removed.join(", ")}</span>
                  )}
                </p>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
