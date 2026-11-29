"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { getNotificationPrefs, updateNotificationPrefs } from "@/app/actions/notification-actions"

type Prefs = { weeklyReports: boolean; sessionAlerts: boolean }

const ROWS: { key: keyof Prefs; label: string; description: string }[] = [
  {
    key: "weeklyReports",
    label: "Weekly Progress Reports",
    description: "An AI-written summary of each child's week, every Monday morning.",
  },
  {
    key: "sessionAlerts",
    label: "Session & Milestone Alerts",
    description: "When a lesson finishes, a badge is earned, a review is due, or engagement dips.",
  },
]

export function NotificationPrefs() {
  const [prefs, setPrefs] = useState<Prefs | null>(null)

  useEffect(() => {
    let cancelled = false
    getNotificationPrefs()
      .then((p) => !cancelled && setPrefs(p))
      .catch(() => !cancelled && setPrefs({ weeklyReports: true, sessionAlerts: true }))
    return () => {
      cancelled = true
    }
  }, [])

  const toggle = async (key: keyof Prefs, value: boolean) => {
    if (!prefs) return
    const previous = prefs
    setPrefs({ ...prefs, [key]: value })
    try {
      await updateNotificationPrefs({ [key]: value })
    } catch {
      setPrefs(previous)
      toast.error("Couldn't save your notification settings")
    }
  }

  return (
    <div className="space-y-4">
      {ROWS.map((row) => (
        <div key={row.key} className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor={`pref-${row.key}`}>{row.label}</Label>
            <p className="text-sm text-slate-500">{row.description}</p>
          </div>
          <Switch
            id={`pref-${row.key}`}
            checked={prefs?.[row.key] ?? true}
            disabled={!prefs}
            onCheckedChange={(v) => toggle(row.key, v)}
          />
        </div>
      ))}
    </div>
  )
}
