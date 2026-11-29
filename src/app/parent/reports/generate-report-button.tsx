"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { generateReportNow } from "@/app/actions/notification-actions"

export function GenerateReportButton({ studentId }: { studentId: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  return (
    <Button
      variant="outline"
      size="sm"
      className="rounded-full"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            const r = await generateReportNow(studentId)
            if (r.reportId) router.push(`/parent/reports/${r.reportId}`)
            else toast.info(r.message)
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Could not generate report")
          }
        })
      }
    >
      {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
      {pending ? "Writing report…" : "This week so far"}
    </Button>
  )
}
