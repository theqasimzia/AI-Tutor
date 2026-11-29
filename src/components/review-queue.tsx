"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { Brain, ChevronRight } from "lucide-react"
import { getStudentReviewQueue } from "@/lib/queries/student"

type ReviewItem = Awaited<ReturnType<typeof getStudentReviewQueue>>[number]

/** Spaced-repetition "time to review" strip. Renders nothing when nothing is due. */
export function ReviewQueue({ studentId }: { studentId: string }) {
  const [state, setState] = useState<{ id: string; items: ReviewItem[] } | null>(null)

  useEffect(() => {
    let cancelled = false
    getStudentReviewQueue(studentId)
      .then((items) => !cancelled && setState({ id: studentId, items }))
      .catch(() => !cancelled && setState({ id: studentId, items: [] }))
    return () => {
      cancelled = true
    }
  }, [studentId])

  const items = state?.id === studentId ? state.items : []
  if (items.length === 0) return null

  return (
    <section className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-5">
      <div className="mb-3 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100">
          <Brain className="h-5 w-5 text-amber-600" />
        </div>
        <div>
          <h2 className="font-bold text-slate-800">Time to review</h2>
          <p className="text-sm text-slate-500">
            A quick refresh now helps these stick for good.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((r) =>
          r.lessonId ? (
            <Link
              key={r.topic}
              href={`/lesson/${r.lessonId}`}
              className="flex items-center gap-1 rounded-full border border-amber-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:border-amber-400"
            >
              {r.topic} <ChevronRight className="h-3.5 w-3.5 text-amber-500" />
            </Link>
          ) : (
            <span
              key={r.topic}
              className="rounded-full border border-amber-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700"
            >
              {r.topic}
            </span>
          )
        )}
      </div>
    </section>
  )
}
