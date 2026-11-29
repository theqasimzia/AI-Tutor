import { timingSafeEqual } from "node:crypto"

/**
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Refuse everything when the
 * secret isn't configured so the endpoints are never left open.
 */
export function isAuthorizedCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const header = req.headers.get("authorization") ?? ""
  const expected = `Bearer ${secret}`
  const a = Buffer.from(header)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
