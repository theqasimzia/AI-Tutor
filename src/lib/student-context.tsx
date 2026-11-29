"use client"

import { createContext, useContext, useState, useEffect, ReactNode } from "react"
import { useSession } from "next-auth/react"
import { getStudentsForParent } from "@/app/actions/student-actions"

type StudentData = {
  id: string
  name: string
  grade: string | null
  xp: number
  avatar: string | null
  interests: string[]
}

type StudentContextType = {
  students: StudentData[]
  selectedStudent: StudentData | null
  setSelectedStudentId: (id: string) => void
  /** Apply a local update after a successful server action (e.g. new avatar). */
  patchStudent: (id: string, patch: Partial<Omit<StudentData, "id">>) => void
  loading: boolean
}

const SELECTED_STUDENT_STORAGE_KEY = "tutor-selected-student-id"

const StudentContext = createContext<StudentContextType>({
  students: [],
  selectedStudent: null,
  setSelectedStudentId: () => {},
  patchStudent: () => {},
  loading: true,
})

export function StudentProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession()
  const [students, setStudents] = useState<StudentData[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const loading = loadedFor !== session?.user?.id

  const setSelectedStudentId = (id: string) => {
    setSelectedId(id)
    if (typeof window !== "undefined") {
      localStorage.setItem(SELECTED_STUDENT_STORAGE_KEY, id)
    }
  }

  const patchStudent = (id: string, patch: Partial<Omit<StudentData, "id">>) => {
    setStudents((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }

  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return
    let cancelled = false
    getStudentsForParent(userId).then((data) => {
      if (cancelled) return
      setStudents(data)
      if (data.length > 0) {
        const saved =
          typeof window !== "undefined"
            ? localStorage.getItem(SELECTED_STUDENT_STORAGE_KEY)
            : null
        const validId =
          saved && data.some((s) => s.id === saved) ? saved : data[0].id
        setSelectedId(validId)
        if (typeof window !== "undefined") {
          localStorage.setItem(SELECTED_STUDENT_STORAGE_KEY, validId)
        }
      }
      setLoadedFor(userId)
    })
    return () => {
      cancelled = true
    }
  }, [session?.user?.id])

  const selectedStudent = students.find((s) => s.id === selectedId) ?? null

  return (
    <StudentContext.Provider
      value={{
        students,
        selectedStudent,
        setSelectedStudentId,
        patchStudent,
        loading,
      }}
    >
      {children}
    </StudentContext.Provider>
  )
}

export function useStudent() {
  return useContext(StudentContext)
}
