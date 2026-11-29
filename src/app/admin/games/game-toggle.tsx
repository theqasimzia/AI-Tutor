"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Switch } from "@/components/ui/switch"
import { setGameTemplateEnabled } from "@/app/actions/admin-actions"

export function GameToggle({ templateId, name, enabled }: { templateId: string; name: string; enabled: boolean }) {
  const [on, setOn] = useState(enabled)
  const [pending, startTransition] = useTransition()

  return (
    <Switch
      checked={on}
      disabled={pending}
      aria-label={`${on ? "Disable" : "Enable"} ${name}`}
      onCheckedChange={(next) => {
        setOn(next)
        startTransition(async () => {
          try {
            await setGameTemplateEnabled(templateId, next)
            toast.success(`${name} ${next ? "enabled" : "disabled"}`)
          } catch (e) {
            setOn(!next)
            toast.error(e instanceof Error ? e.message : "Could not update game")
          }
        })
      }}
    />
  )
}
