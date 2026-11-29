"use client"

import dynamic from "next/dynamic"
import { useParams, useRouter } from "next/navigation"
import { useChat, type UIMessage } from "@ai-sdk/react"
import { DefaultChatTransport } from "ai"
import { useSession } from "next-auth/react"
import { useState, useEffect, useRef, useMemo, useCallback, FormEvent } from "react"
import {
  ArrowLeft,
  Send,
  Sparkles,
  Award,
  CheckCircle2,
  XCircle,
  Gamepad2,
  Volume2,
  VolumeX,
  Loader2,
  Mic,
  Square,
} from "lucide-react"
import { motion } from "framer-motion"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { getLessonById } from "@/lib/queries/curriculum"
import { createTutorSession } from "@/app/actions/tutor-actions"
import { startLesson } from "@/app/actions/student-actions"
import { useStudent } from "@/lib/student-context"
import { getAvatar } from "@/lib/avatars"
import { useTutorVoice, type TutorVoiceState } from "@/lib/voice/use-tutor-voice"
import { useSpeechRecognition } from "@/lib/voice/use-speech-recognition"
import type { AvatarActivity } from "@/components/avatar/tutor-avatar"

const TutorAvatar = dynamic(() => import("@/components/avatar/tutor-avatar"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-3xl bg-violet-100/60" />,
})

const AUTO_SPEAK_STORAGE_KEY = "tutor-auto-speak"

function readAutoSpeakPreference(): boolean {
  try {
    return typeof window === "undefined" || localStorage.getItem(AUTO_SPEAK_STORAGE_KEY) !== "off"
  } catch {
    return true
  }
}

type QuizData = {
  question: string
  options: string[]
  correctIndex: number
  hint: string
  bloomLevel: number
}

type GameData = {
  gameType: string
  title: string
  items: { question: string; answer: string; distractors?: string[] }[]
  difficulty: string
}

type SessionEndData = {
  summary: string
  score: number
  recommendation: string
}

function getTextFromMessage(msg: UIMessage): string {
  return msg.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("")
}

export default function LessonPage() {
  const params = useParams()
  const router = useRouter()
  const { data: session } = useSession()
  const { selectedStudent, loading: studentLoading } = useStudent()
  const lessonId = params.id?.toString() ?? ""

  const [lessonSession, setLessonSession] = useState<{
    lessonId: string
    studentId: string
    sessionId: string
  } | null>(null)
  const [lessonTitle, setLessonTitle] = useState("Lesson")
  const [subjectName, setSubjectName] = useState("Subject")
  const [keyStage, setKeyStage] = useState("")
  // Derived so switching student/lesson invalidates the session without a reset effect
  const ready =
    !!lessonSession &&
    lessonSession.lessonId === lessonId &&
    lessonSession.studentId === selectedStudent?.id
  const studentId = ready ? lessonSession.studentId : null
  const tutorSessionId = ready ? lessonSession.sessionId : null

  const [inputValue, setInputValue] = useState("")
  const [activeQuiz, setActiveQuiz] = useState<QuizData | null>(null)
  const [quizAnswer, setQuizAnswer] = useState<number | null>(null)
  const [showQuizResult, setShowQuizResult] = useState(false)
  const [activeGame, setActiveGame] = useState<GameData | null>(null)
  const [sessionEnd, setSessionEnd] = useState<SessionEndData | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  const initSent = useRef(false)

  useEffect(() => {
    if (!lessonId || !session?.user?.id || studentLoading || !selectedStudent?.id) {
      return
    }

    const sid = selectedStudent.id
    let cancelled = false

    async function initLesson() {
      try {
        const lesson = await getLessonById(lessonId)
        if (cancelled) return
        if (lesson) {
          setLessonTitle(lesson.title)
          setSubjectName(lesson.module?.subject?.name ?? "Subject")
          setKeyStage(lesson.module?.subject?.keyStage ?? "")
        }
        await startLesson(sid, lessonId)
        const ts = await createTutorSession(sid, lessonId)
        if (cancelled) return
        setLessonSession({ lessonId, studentId: sid, sessionId: ts.id })
      } catch (e) {
        if (!cancelled) {
          toast.error(
            e instanceof Error ? e.message : "Could not start lesson"
          )
        }
      }
    }

    initSent.current = false
    void initLesson()

    return () => {
      cancelled = true
    }
  }, [lessonId, session?.user?.id, selectedStudent?.id, studentLoading])

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/tutor/chat",
      }),
    []
  )

  const { messages, sendMessage: sendChatMessage, status, addToolOutput } = useChat({
    transport,
    onToolCall({ toolCall }) {
      if (toolCall.dynamic) return

      const toolInput = toolCall.input as Record<string, unknown>
      const { toolCallId, toolName } = toolCall

      if (toolName === "generate_quiz") {
        setActiveQuiz(toolInput as unknown as QuizData)
        addToolOutput({
          tool: "generate_quiz",
          toolCallId,
          output: { displayed: true },
        })
        return
      }

      if (toolName === "launch_game") {
        setActiveGame(toolInput as unknown as GameData)
        addToolOutput({
          tool: "launch_game",
          toolCallId,
          output: { displayed: true },
        })
        return
      }

      if (toolName === "end_session") {
        setSessionEnd(toolInput as unknown as SessionEndData)
        addToolOutput({
          tool: "end_session",
          toolCallId,
          output: { ended: true },
        })
        return
      }

      if (toolName === "update_mastery") {
        addToolOutput({
          tool: "update_mastery",
          toolCallId,
          output: { recorded: true },
        })
      }
    },
  })

  // Session context travels with every request (read at call time, not during render)
  const sendMessage = useCallback(
    (message: { text: string }) =>
      sendChatMessage(message, {
        body: { sessionId: tutorSessionId, studentId, lessonId },
      }),
    [sendChatMessage, tutorSessionId, studentId, lessonId]
  )

  const isLoading = status === "submitted" || status === "streaming"
  const inputBlocked = isLoading || !!activeQuiz || !!activeGame

  // --- Voice: avatar TTS output + child's speech input ---
  const avatar = getAvatar(selectedStudent?.avatar)
  const voice = useTutorVoice({ voice: avatar.voice })
  const [autoSpeak, setAutoSpeak] = useState(readAutoSpeakPreference)
  const spokenMessageIds = useRef(new Set<string>())

  const speech = useSpeechRecognition({
    onFinal: (text) => {
      if (inputBlocked) {
        setInputValue(text)
        return
      }
      sendMessage({ text })
      setInputValue("")
    },
    onError: (message) => toast.error(message),
  })

  const toggleAutoSpeak = () => {
    const next = !autoSpeak
    setAutoSpeak(next)
    if (!next) voice.stop()
    try {
      localStorage.setItem(AUTO_SPEAK_STORAGE_KEY, next ? "on" : "off")
    } catch {
      // storage unavailable — preference just won't persist
    }
  }

  const toggleListening = () => {
    if (speech.listening) {
      speech.stop()
      return
    }
    voice.stop()
    speech.start()
  }

  const speakMessage = (id: string, text: string) => {
    if (voice.activeKey === id && voice.state !== "idle") {
      voice.stop()
      return
    }
    spokenMessageIds.current.add(id)
    voice.speak(text, id).catch((e) => {
      toast.error(e instanceof Error ? e.message : "Could not play voice")
    })
  }

  // Auto-read each finished tutor reply aloud (with lip-sync) when voice is on
  useEffect(() => {
    if (!autoSpeak || status !== "ready" || speech.listening) return
    const last = messages[messages.length - 1]
    if (!last || last.role !== "assistant" || spokenMessageIds.current.has(last.id)) return
    const text = getTextFromMessage(last)
    if (!text) return
    spokenMessageIds.current.add(last.id)
    // Autoplay can be refused before the first user gesture — the per-message button still works
    voice.speak(text, last.id).catch(() => {})
  }, [autoSpeak, status, messages, speech.listening, voice])

  const avatarActivity: AvatarActivity = speech.listening
    ? "listening"
    : isLoading && voice.state === "idle"
      ? "thinking"
      : "idle"

  useEffect(() => {
    if (ready && !initSent.current && studentId && tutorSessionId) {
      initSent.current = true
      sendMessage({ text: "Hi! I'm ready to learn." })
    }
  }, [ready, studentId, tutorSessionId, sendMessage])

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    })
  }, [messages, activeQuiz, activeGame])

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!inputValue.trim() || inputBlocked) return
    voice.stop()
    sendMessage({ text: inputValue })
    setInputValue("")
  }

  const handleQuizAnswer = (idx: number) => {
    if (showQuizResult || !activeQuiz) return
    setQuizAnswer(idx)
  }

  const handleQuizSubmit = () => {
    if (quizAnswer === null || !activeQuiz) return
    setShowQuizResult(true)
    const correct = quizAnswer === activeQuiz.correctIndex

    setTimeout(() => {
      const answer = activeQuiz.options[quizAnswer]
      const correctAnswer = activeQuiz.options[activeQuiz.correctIndex]
      setActiveQuiz(null)
      setQuizAnswer(null)
      setShowQuizResult(false)
      sendMessage({
        text: correct
          ? `I answered "${answer}" and it was CORRECT.`
          : `I answered "${answer}" but the correct answer was "${correctAnswer}".`,
      })
    }, 2000)
  }

  const handleGameComplete = (score: number) => {
    const title = activeGame?.title
    const total = activeGame?.items.length
    setActiveGame(null)
    sendMessage({
      text: `I completed the game "${title}" and scored ${score} out of ${total}.`,
    })
  }

  if (studentLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="space-y-4 text-center">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            className="mx-auto h-16 w-16 rounded-full border-4 border-violet-200 border-t-violet-600"
          />
          <p className="font-medium text-slate-500">
            Preparing your lesson...
          </p>
        </div>
      </div>
    )
  }

  if (!selectedStudent) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md space-y-4 text-center">
          <p className="font-medium text-slate-700">
            No student profile found. Add a child from the parent dashboard first.
          </p>
          <Button onClick={() => router.push("/student/dashboard")}>
            Back to Dashboard
          </Button>
        </div>
      </div>
    )
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="space-y-4 text-center">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            className="mx-auto h-16 w-16 rounded-full border-4 border-violet-200 border-t-violet-600"
          />
          <p className="font-medium text-slate-500">
            Preparing your lesson...
          </p>
        </div>
      </div>
    )
  }

  if (sessionEnd) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="w-full max-w-lg space-y-6"
        >
          <div className="rounded-3xl bg-gradient-to-br from-green-500 to-emerald-600 p-8 text-center text-white shadow-xl">
            <Award className="mx-auto mb-4 h-16 w-16 text-yellow-300" />
            <h2 className="text-3xl font-extrabold">Lesson Complete!</h2>
            <p className="mt-2 text-white/80">Score: {sessionEnd.score}%</p>
            <p className="text-white/80">
              +{Math.round(sessionEnd.score * 1.5)} XP
            </p>
          </div>
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="font-bold text-slate-800">Summary</h3>
            <p className="text-slate-600">{sessionEnd.summary}</p>
            <h3 className="pt-2 font-bold text-slate-800">
              What to focus on next
            </h3>
            <p className="text-slate-600">{sessionEnd.recommendation}</p>
          </div>
          <div className="flex gap-3">
            <Button
              onClick={() => router.push("/student/lessons")}
              className="h-12 flex-1 rounded-full bg-violet-600 font-bold text-white hover:bg-violet-700"
            >
              Back to Curriculum
            </Button>
            <Button
              onClick={() => router.push("/student/dashboard")}
              variant="outline"
              className="h-12 flex-1 rounded-full font-bold"
            >
              Dashboard
            </Button>
          </div>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="flex h-dvh flex-col bg-slate-50">
      <header className="z-50 flex h-14 shrink-0 items-center justify-between border-b border-slate-200/60 bg-white/80 px-4 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            onClick={() => router.push("/student/lessons")}
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5 text-slate-600" />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold leading-tight text-slate-800">
              {lessonTitle}
            </h1>
            <p className="text-xs text-slate-500">
              {subjectName} {keyStage && `• ${keyStage}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className={`rounded-full text-xs ${autoSpeak ? "text-violet-700" : "text-slate-500"}`}
            onClick={toggleAutoSpeak}
            aria-pressed={autoSpeak}
            title={autoSpeak ? "Turn tutor voice off" : "Turn tutor voice on"}
          >
            {autoSpeak ? (
              <Volume2 className="mr-1 h-4 w-4" />
            ) : (
              <VolumeX className="mr-1 h-4 w-4" />
            )}
            {autoSpeak ? "Voice on" : "Voice off"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full text-xs"
            onClick={() => router.push("/student/dashboard")}
          >
            Exit
          </Button>
        </div>
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col lg:flex-row lg:gap-6 lg:px-4">
        <aside className="flex shrink-0 items-center gap-4 border-b border-slate-200/60 px-4 py-2 lg:w-80 lg:flex-col lg:justify-center lg:border-0 lg:py-6">
          <div className="h-32 w-32 shrink-0 overflow-hidden rounded-3xl bg-gradient-to-b from-violet-100 to-sky-50 lg:h-72 lg:w-72">
            <TutorAvatar
              avatar={avatar}
              getMouth={voice.getMouth}
              activity={avatarActivity}
              className="h-full w-full"
            />
          </div>
          <div className="min-w-0 lg:text-center">
            <p className="flex items-center gap-1.5 font-bold text-slate-800 lg:justify-center">
              <Sparkles className="h-4 w-4 text-violet-500" /> {avatar.name}
            </p>
            <p className="text-sm text-slate-500" aria-live="polite">
              {speech.listening
                ? "Listening…"
                : voice.state === "loading"
                  ? "Getting ready to speak…"
                  : voice.state === "speaking"
                    ? "Speaking…"
                    : isLoading
                      ? "Thinking…"
                      : "Your AI tutor"}
            </p>
            {voice.state === "speaking" && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-1 h-7 rounded-full px-3 text-xs text-violet-700"
                onClick={voice.stop}
              >
                <Square className="mr-1 h-3 w-3" /> Stop talking
              </Button>
            )}
          </div>
        </aside>

        <div className="flex min-h-0 flex-1 flex-col">
          <div
            ref={scrollRef}
            className="w-full flex-1 space-y-4 overflow-y-auto px-4 py-6"
          >
            {messages
              .filter((m) => m.role === "user" || m.role === "assistant")
              .map((m) => {
                const text = getTextFromMessage(m)
                if (!text) return null
                return (
                  <ChatBubble
                    key={m.id}
                    role={m.role as "user" | "assistant"}
                    content={text}
                    tutorName={avatar.name}
                    speakState={
                      m.role === "assistant"
                        ? voice.activeKey === m.id
                          ? voice.state
                          : "idle"
                        : undefined
                    }
                    onSpeak={() => speakMessage(m.id, text)}
                  />
                )
              })}

            {activeQuiz && (
              <QuizCard
                quiz={activeQuiz}
                selectedAnswer={quizAnswer}
                showResult={showQuizResult}
                onSelect={handleQuizAnswer}
                onSubmit={handleQuizSubmit}
              />
            )}

            {activeGame && (
              <MiniGame game={activeGame} onComplete={handleGameComplete} />
            )}

            {isLoading && !activeQuiz && !activeGame && (
              <div className="flex items-center gap-2 pl-2 text-sm text-slate-400">
                <motion.div
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1.5, repeat: Infinity }}
                  className="flex gap-1"
                >
                  <span className="h-2 w-2 rounded-full bg-violet-400" />
                  <span className="h-2 w-2 rounded-full bg-violet-400" />
                  <span className="h-2 w-2 rounded-full bg-violet-400" />
                </motion.div>
                <span>Thinking...</span>
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md">
            <form onSubmit={handleFormSubmit} className="flex gap-2">
              {speech.supported && (
                <Button
                  type="button"
                  size="icon"
                  onClick={toggleListening}
                  disabled={inputBlocked && !speech.listening}
                  aria-pressed={speech.listening}
                  aria-label={speech.listening ? "Stop listening" : "Speak your answer"}
                  title={speech.listening ? "Stop listening" : "Speak your answer"}
                  className={`h-12 w-12 shrink-0 rounded-full ${
                    speech.listening
                      ? "animate-pulse bg-rose-500 hover:bg-rose-600"
                      : "bg-sky-500 hover:bg-sky-600"
                  }`}
                >
                  {speech.listening ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </Button>
              )}
              <Input
                value={speech.listening ? speech.interim || inputValue : inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={
                  speech.listening
                    ? "Listening… say your answer"
                    : "Type your answer or ask a question..."
                }
                className="h-12 flex-1 rounded-full border-slate-200 bg-slate-50 px-5 text-base"
                disabled={inputBlocked || speech.listening}
              />
              <Button
                type="submit"
                size="icon"
                className="h-12 w-12 shrink-0 rounded-full bg-violet-600 hover:bg-violet-700"
                disabled={inputBlocked || !inputValue.trim() || speech.listening}
                aria-label="Send"
              >
                <Send className="h-5 w-5" />
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}

function ChatBubble({
  role,
  content,
  tutorName,
  speakState,
  onSpeak,
}: {
  role: "user" | "assistant"
  content: string
  tutorName: string
  /** Set for tutor messages to show the read-aloud control. */
  speakState?: TutorVoiceState
  onSpeak: () => void
}) {
  const isAI = role === "assistant"

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex ${isAI ? "justify-start" : "justify-end"}`}
    >
      <div
        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
          isAI
            ? "rounded-tl-sm border border-slate-200 bg-white text-slate-800 shadow-sm"
            : "rounded-tr-sm bg-violet-600 text-white"
        }`}
      >
        {isAI && (
          <div className="mb-1 flex items-center justify-between gap-2 text-xs font-bold text-violet-600">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3 w-3" /> {tutorName}
            </span>
            {speakState ? <TutorSpeakButton state={speakState} onClick={onSpeak} /> : null}
          </div>
        )}
        {content}
      </div>
    </motion.div>
  )
}

function TutorSpeakButton({ state, onClick }: { state: TutorVoiceState; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-7 w-7 shrink-0 rounded-full text-violet-600 hover:bg-violet-100"
      onClick={onClick}
      aria-label={state === "idle" ? "Read aloud" : "Stop reading"}
      title={state === "idle" ? "Read aloud" : "Stop reading"}
    >
      {state === "loading" ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : state === "speaking" ? (
        <Square className="h-3.5 w-3.5" />
      ) : (
        <Volume2 className="h-3.5 w-3.5" />
      )}
    </Button>
  )
}

function QuizCard({
  quiz,
  selectedAnswer,
  showResult,
  onSelect,
  onSubmit,
}: {
  quiz: QuizData
  selectedAnswer: number | null
  showResult: boolean
  onSelect: (i: number) => void
  onSubmit: () => void
}) {
  const isCorrect = selectedAnswer === quiz.correctIndex

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="mx-auto max-w-lg space-y-4 rounded-2xl border-2 border-violet-200 bg-white p-5 shadow-md"
    >
      <div className="flex items-center gap-2 text-sm font-bold text-violet-600">
        <CheckCircle2 className="h-4 w-4" /> Quiz Time!
      </div>
      <p className="text-lg font-bold text-slate-800">{quiz.question}</p>

      <div className="space-y-2">
        {quiz.options.map((opt, i) => {
          let cls =
            "border-slate-200 hover:border-violet-300 hover:bg-violet-50 cursor-pointer"
          if (showResult) {
            if (i === quiz.correctIndex) cls = "border-green-300 bg-green-50"
            else if (i === selectedAnswer)
              cls = "border-red-300 bg-red-50"
            else cls = "border-slate-100 opacity-50"
          } else if (selectedAnswer === i) {
            cls = "border-violet-400 bg-violet-50 ring-2 ring-violet-200"
          }

          return (
            <button
              key={i}
              onClick={() => onSelect(i)}
              disabled={showResult}
              className={`flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left transition-all ${cls}`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">
                {showResult && i === quiz.correctIndex ? (
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                ) : showResult && i === selectedAnswer ? (
                  <XCircle className="h-5 w-5 text-red-500" />
                ) : (
                  String.fromCharCode(65 + i)
                )}
              </span>
              <span className="font-medium text-slate-700">{opt}</span>
            </button>
          )
        })}
      </div>

      {showResult && (
        <div
          className={`rounded-xl p-3 text-sm ${isCorrect ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}
        >
          {isCorrect ? "Brilliant! Well done!" : `Not quite. ${quiz.hint}`}
        </div>
      )}

      {!showResult && (
        <Button
          onClick={onSubmit}
          disabled={selectedAnswer === null}
          className="h-11 w-full rounded-full bg-violet-600 font-bold hover:bg-violet-700"
        >
          Check Answer
        </Button>
      )}
    </motion.div>
  )
}

function MiniGame({
  game,
  onComplete,
}: {
  game: GameData
  onComplete: (score: number) => void
}) {
  const [currentIdx, setCurrentIdx] = useState(0)
  const [score, setScore] = useState(0)
  const [answered, setAnswered] = useState(false)
  // Shuffle each item's options once so they don't jump around on re-render
  const [shuffledOptions] = useState(() =>
    game.items.map((it) =>
      [it.answer, ...(it.distractors || [])].sort(() => Math.random() - 0.5)
    )
  )

  const item = game.items[currentIdx]
  if (!item) return null

  const options = shuffledOptions[currentIdx] ?? [item.answer]

  const handleAnswer = (selected: string) => {
    if (answered) return
    setAnswered(true)
    const correct = selected === item.answer
    if (correct) setScore((s) => s + 1)

    setTimeout(() => {
      setAnswered(false)
      if (currentIdx + 1 < game.items.length) {
        setCurrentIdx((i) => i + 1)
      } else {
        onComplete(score + (correct ? 1 : 0))
      }
    }, 1000)
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="mx-auto max-w-lg space-y-4 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 p-5 text-white shadow-xl"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-bold">
          <Gamepad2 className="h-4 w-4" /> {game.title}
        </div>
        <span className="rounded-full bg-white/20 px-2 py-1 text-xs">
          {currentIdx + 1}/{game.items.length}
        </span>
      </div>

      <p className="py-4 text-center text-xl font-bold">{item.question}</p>

      <div className="grid grid-cols-2 gap-2">
        {options.map((opt, i) => (
          <button
            key={i}
            onClick={() => handleAnswer(opt)}
            disabled={answered}
            className={`rounded-xl p-3 text-sm font-bold transition-all ${
              answered && opt === item.answer
                ? "bg-green-400 text-white"
                : answered
                  ? "bg-white/10 opacity-50"
                  : "bg-white/20 hover:bg-white/30 active:scale-95"
            }`}
          >
            {opt}
          </button>
        ))}
      </div>

      <div className="flex justify-between pt-2 text-xs text-white/60">
        <span>
          Score: {score}/{game.items.length}
        </span>
        <span className="capitalize">{game.difficulty}</span>
      </div>
    </motion.div>
  )
}
