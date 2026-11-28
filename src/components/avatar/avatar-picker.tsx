"use client"

import dynamic from "next/dynamic"
import { useState } from "react"
import { Check, Loader2, Volume2, Square } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AVATARS, getAvatar } from "@/lib/avatars"
import { useTutorVoice } from "@/lib/voice/use-tutor-voice"
import { updateStudentAvatar } from "@/app/actions/student-actions"
import { useStudent } from "@/lib/student-context"
import { cn } from "@/lib/utils"

const TutorAvatar = dynamic(() => import("./tutor-avatar"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-2xl bg-violet-100/60" />,
})

export function AvatarPicker({
  studentId,
  initialAvatar,
}: {
  studentId?: string
  initialAvatar: string | null
}) {
  const { patchStudent } = useStudent()
  const [savedId, setSavedId] = useState(getAvatar(initialAvatar).id)
  const [selectedId, setSelectedId] = useState(savedId)
  const [saving, setSaving] = useState(false)

  const selected = getAvatar(selectedId)
  const voice = useTutorVoice({ voice: selected.voice })

  const choose = (id: string) => {
    voice.stop()
    setSelectedId(id)
  }

  const preview = async () => {
    if (voice.state !== "idle") {
      voice.stop()
      return
    }
    try {
      await voice.speak(`Hi there! I'm ${selected.name}. ${selected.tagline}. Shall we learn together?`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not play voice")
    }
  }

  const save = async () => {
    if (!studentId) return
    setSaving(true)
    try {
      await updateStudentAvatar(studentId, selectedId)
      setSavedId(selectedId)
      patchStudent(studentId, { avatar: selectedId })
      toast.success(`${selected.name} is now your tutor!`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save avatar")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="border-violet-200">
      <CardHeader>
        <CardTitle>My Tutor</CardTitle>
        <CardDescription>Pick the tutor who teaches your lessons. Tap “Hear my voice” to meet them.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="space-y-3">
            <div className="aspect-square w-full overflow-hidden rounded-2xl bg-gradient-to-b from-violet-50 to-sky-50">
              <TutorAvatar
                avatar={selected}
                getMouth={voice.getMouth}
                className="h-full w-full"
              />
            </div>
            <div className="text-center">
              <p className="font-bold text-slate-800">{selected.name}</p>
              <p className="text-sm text-slate-500">{selected.tagline}</p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full rounded-full"
              onClick={preview}
            >
              {voice.state === "loading" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : voice.state === "speaking" ? (
                <Square className="mr-2 h-4 w-4" />
              ) : (
                <Volume2 className="mr-2 h-4 w-4" />
              )}
              {voice.state === "speaking" ? "Stop" : "Hear my voice"}
            </Button>
          </div>

          <div className="grid grid-cols-2 content-start gap-2 sm:grid-cols-2">
            {AVATARS.map((a) => {
              const isSelected = a.id === selectedId
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => choose(a.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-all",
                    isSelected
                      ? "border-violet-500 bg-violet-50 ring-2 ring-violet-200"
                      : "border-slate-200 hover:border-violet-300 hover:bg-violet-50/50"
                  )}
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white shadow-sm"
                    style={{ backgroundColor: a.headColor }}
                  >
                    {a.id === savedId ? <Check className="h-5 w-5" /> : a.name[0]}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-800">{a.name}</span>
                    <span className="block truncate text-xs text-slate-500">{a.tagline}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <Button
          onClick={save}
          disabled={!studentId || saving || selectedId === savedId}
          className="w-full rounded-full bg-violet-600 font-bold hover:bg-violet-700"
        >
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {selectedId === savedId ? `${selected.name} is your tutor` : `Choose ${selected.name}`}
        </Button>
      </CardContent>
    </Card>
  )
}
