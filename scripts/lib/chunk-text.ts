/** Split long text into overlapping chunks for embedding (approx token-safe sizes). */
export function chunkText(
  text: string,
  maxChars = 1800,
  overlap = 250
): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim()
  if (!cleaned) return []

  if (cleaned.length <= maxChars) return [cleaned]

  const chunks: string[] = []
  let start = 0
  while (start < cleaned.length) {
    let end = Math.min(start + maxChars, cleaned.length)
    if (end < cleaned.length) {
      const slice = cleaned.slice(start, end)
      const lastPeriod = slice.lastIndexOf(". ")
      const lastSpace = slice.lastIndexOf(" ")
      const breakAt =
        lastPeriod > maxChars * 0.5 ? lastPeriod + 1 : lastSpace > 0 ? lastSpace : end
      end = start + breakAt
    }
    const piece = cleaned.slice(start, end).trim()
    if (piece.length > 0) chunks.push(piece)
    if (end >= cleaned.length) break
    start = Math.max(end - overlap, start + 1)
  }
  return chunks
}
