/**
 * Authorisation helpers for server actions and "use server" query functions.
 * Every exported "use server" function is a public endpoint — always guard it.
 */

import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import prisma from "@/lib/prisma"

export async function requireSession() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) throw new Error("Unauthorized")
  return session
}

export async function requireAdmin() {
  const session = await requireSession()
  if (session.user.role !== "ADMIN") throw new Error("Unauthorized: admin access required")
  return session
}

/** The signed-in user must be the student's parent (admins may read any student). */
export async function requireStudentAccess(studentId: string, opts: { allowAdmin?: boolean } = { allowAdmin: true }) {
  const session = await requireSession()
  if (opts.allowAdmin && session.user.role === "ADMIN") return session
  const student = await prisma.student.findUnique({ where: { id: studentId }, select: { parentId: true } })
  if (!student || student.parentId !== session.user.id) {
    throw new Error("Unauthorized")
  }
  return session
}

/** The signed-in user must be `userId` (admins may act for anyone). */
export async function requireSelfOrAdmin(userId: string) {
  const session = await requireSession()
  if (session.user.id !== userId && session.user.role !== "ADMIN") throw new Error("Unauthorized")
  return session
}
