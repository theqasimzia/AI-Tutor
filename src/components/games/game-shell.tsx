"use client"

import { motion } from "framer-motion"
import { Gamepad2 } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function GameShell({
  title,
  templateName,
  progress,
  score,
  difficulty,
  className,
  children,
  footer,
}: {
  title: string
  templateName: string
  /** e.g. "3/6" */
  progress?: string
  score?: string
  difficulty: string
  className?: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className={cn(
        "mx-auto w-full max-w-lg space-y-4 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 p-5 text-white shadow-xl",
        className
      )}
      role="region"
      aria-label={`${templateName}: ${title}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">{templateName}</p>
          <p className="flex items-center gap-2 truncate text-sm font-bold">
            <Gamepad2 className="h-4 w-4 shrink-0" /> {title}
          </p>
        </div>
        {progress && (
          <span className="shrink-0 rounded-full bg-white/20 px-2 py-1 text-xs tabular-nums">{progress}</span>
        )}
      </div>

      {children}

      <div className="flex justify-between pt-1 text-xs text-white/70">
        <span className="tabular-nums">{score ?? ""}</span>
        {footer}
        <span className="capitalize">{difficulty}</span>
      </div>
    </motion.div>
  )
}

export function OptionButton({
  children,
  onClick,
  state = "idle",
  disabled,
  className,
}: {
  children: ReactNode
  onClick: () => void
  state?: "idle" | "correct" | "wrong" | "dim" | "selected"
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "rounded-xl p-3 text-sm font-bold transition-all",
        state === "correct" && "bg-green-400 text-white",
        state === "wrong" && "bg-rose-400 text-white",
        state === "dim" && "bg-white/10 opacity-50",
        state === "selected" && "bg-white text-violet-700 ring-2 ring-white",
        state === "idle" && "bg-white/20 hover:bg-white/30 active:scale-95",
        className
      )}
    >
      {children}
    </button>
  )
}
