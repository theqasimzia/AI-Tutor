import Link from "next/link"
import { redirect } from "next/navigation"
import { getServerSession } from "next-auth"
import { FileText, ChevronRight } from "lucide-react"
import { authOptions } from "@/lib/auth"
import prisma from "@/lib/prisma"
import { formatWeekLabel, addDays } from "@/lib/reports/dates"
import { GenerateReportButton } from "./generate-report-button"

export const metadata = { title: "Weekly Reports" }
export const dynamic = "force-dynamic"

export default async function ReportsPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) redirect("/login")

  const children = await prisma.student.findMany({
    where: { parentId: session.user.id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      parentReports: {
        orderBy: { weekStart: "desc" },
        take: 12,
        select: { id: true, weekStart: true, summary: true },
      },
    },
  })

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Weekly Reports</h1>
        <p className="text-slate-500">
          Every Monday the AI tutor writes a short report on each child&apos;s week — what went well,
          what needs practice, and one thing to try at home.
        </p>
      </div>

      {children.length === 0 && (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-slate-500">
          Add a child to start receiving reports.
        </p>
      )}

      {children.map((child) => (
        <section key={child.id} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-800">{child.name}</h2>
            <GenerateReportButton studentId={child.id} />
          </div>
          {child.parentReports.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
              No reports yet. The first one arrives the Monday after {child.name.split(" ")[0]}&apos;s first lesson.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {child.parentReports.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/parent/reports/${r.id}`}
                    className="flex items-center gap-4 p-4 transition-colors hover:bg-slate-50"
                  >
                    <FileText className="h-5 w-5 shrink-0 text-violet-500" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-800">
                        Week of {formatWeekLabel(r.weekStart)} – {formatWeekLabel(addDays(r.weekStart, 6))}
                      </span>
                      <span className="block truncate text-sm text-slate-500">{r.summary}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
