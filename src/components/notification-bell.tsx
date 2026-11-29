"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Bell, BookOpenCheck, Brain, FileText, Trophy, TrendingDown, CheckCheck } from "lucide-react"
import type { NotificationType } from "@prisma/client"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/app/actions/notification-actions"
import { cn } from "@/lib/utils"

type Notifications = Awaited<ReturnType<typeof getMyNotifications>>

const POLL_MS = 60_000

const ICONS: Record<NotificationType, typeof Bell> = {
  SESSION_COMPLETE: BookOpenCheck,
  WEEKLY_REPORT: FileText,
  ACHIEVEMENT: Trophy,
  REVIEW_DUE: Brain,
  LOW_ENGAGEMENT: TrendingDown,
}

function timeAgo(d: Date) {
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000)
  if (s < 60) return "just now"
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

export function NotificationBell() {
  const router = useRouter()
  const [data, setData] = useState<Notifications>({ items: [], unread: 0 })

  const refresh = useCallback(() => {
    getMyNotifications(20)
      .then(setData)
      .catch(() => {})
  }, [])

  useEffect(() => {
    let cancelled = false
    const load = () =>
      getMyNotifications(20)
        .then((d) => !cancelled && setData(d))
        .catch(() => {})
    load()
    const t = setInterval(load, POLL_MS)
    return () => {
      cancelled = true
      clearInterval(t)
    }
  }, [])

  const open = async (n: Notifications["items"][number]) => {
    if (!n.readAt) {
      setData((d) => ({
        unread: Math.max(0, d.unread - 1),
        items: d.items.map((i) => (i.id === n.id ? { ...i, readAt: new Date() } : i)),
      }))
      markNotificationRead(n.id).catch(() => {})
    }
    if (n.link) router.push(n.link)
  }

  const markAll = async () => {
    setData((d) => ({ unread: 0, items: d.items.map((i) => ({ ...i, readAt: i.readAt ?? new Date() })) }))
    await markAllNotificationsRead().catch(() => {})
    refresh()
  }

  return (
    <DropdownMenu onOpenChange={(o) => o && refresh()}>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          className="relative rounded-full text-slate-500 hover:text-slate-700"
          aria-label={data.unread ? `Notifications, ${data.unread} unread` : "Notifications"}
        >
          <Bell className="h-5 w-5" />
          {data.unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[10px] font-bold text-white">
              {data.unread > 9 ? "9+" : data.unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between px-3 py-2">
          <DropdownMenuLabel className="p-0">Notifications</DropdownMenuLabel>
          {data.unread > 0 && (
            <button
              type="button"
              onClick={markAll}
              className="flex items-center gap-1 text-xs font-semibold text-violet-600 hover:text-violet-700"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <div className="max-h-96 overflow-y-auto">
          {data.items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">
              You&apos;re all caught up. Session summaries and weekly reports will appear here.
            </p>
          ) : (
            data.items.map((n) => {
              const Icon = ICONS[n.type] ?? Bell
              return (
                <DropdownMenuItem
                  key={n.id}
                  onSelect={() => open(n)}
                  className={cn("flex cursor-pointer items-start gap-3 rounded-none px-3 py-3", !n.readAt && "bg-violet-50/60")}
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className={cn("text-sm text-slate-800", !n.readAt && "font-semibold")}>{n.title}</span>
                      {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-violet-500" aria-label="unread" />}
                    </span>
                    <span className="line-clamp-2 text-xs text-slate-500">{n.body}</span>
                    <span className="text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
                  </span>
                </DropdownMenuItem>
              )
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
