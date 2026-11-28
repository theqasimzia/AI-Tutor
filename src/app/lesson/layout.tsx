import { StudentProvider } from "@/lib/student-context"

export default function LessonLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <StudentProvider>{children}</StudentProvider>
}
