import prisma from "@/lib/prisma"
import { GAME_TEMPLATES } from "@/lib/games/registry"
import { GameToggle } from "./game-toggle"

export const dynamic = "force-dynamic"

export default async function AdminGamesPage() {
  const [settings, plays, accuracy] = await Promise.all([
    prisma.gameTemplateSetting.findMany(),
    prisma.gameScore.groupBy({ by: ["gameId"], _count: { _all: true } }),
    prisma.learningEvent.groupBy({
      by: ["gameType"],
      where: { type: "GAME" },
      _sum: { correct: true, total: true },
    }),
  ])

  const enabledById = new Map(settings.map((s) => [s.id, s.enabled]))
  const playsById = new Map(plays.map((p) => [p.gameId, p._count._all]))
  const accById = new Map(
    accuracy.map((a) => [
      a.gameType ?? "",
      a._sum.total ? Math.round(((a._sum.correct ?? 0) / a._sum.total) * 100) : null,
    ])
  )

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Game Templates</h1>
        <p className="text-slate-500">
          The AI tutor launches these mini-games during lessons and fills them with content for the
          topic. Turning one off removes it from the tutor&apos;s options immediately.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {GAME_TEMPLATES.map((g) => {
          const enabled = enabledById.get(g.id) ?? true
          const acc = accById.get(g.id)
          return (
            <section
              key={g.id}
              className={`space-y-3 rounded-xl border bg-white p-5 shadow-sm ${enabled ? "border-slate-200" : "border-dashed border-slate-300 opacity-70"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900">{g.name}</h2>
                  <p className="font-mono text-xs text-slate-400">{g.id}</p>
                </div>
                <GameToggle templateId={g.id} name={g.name} enabled={enabled} />
              </div>
              <p className="text-sm text-slate-600">{g.summary}</p>
              <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
                <span className="font-semibold text-slate-600">Tutor uses it for:</span> {g.aiDescription}
              </p>
              <div className="flex gap-4 text-xs text-slate-500">
                <span>
                  <span className="font-semibold text-slate-800">{playsById.get(g.id) ?? 0}</span> plays
                </span>
                <span>
                  <span className="font-semibold text-slate-800">{acc == null ? "—" : `${acc}%`}</span> avg accuracy
                </span>
                <span>
                  {g.minItems}–{g.maxItems} items
                </span>
              </div>
            </section>
          )
        })}
      </div>

      <p className="text-xs text-slate-400">
        New templates are added in code (<code>src/lib/games/registry.ts</code> + a component in{" "}
        <code>src/components/games</code>); the tutor discovers them automatically.
      </p>
    </div>
  )
}
