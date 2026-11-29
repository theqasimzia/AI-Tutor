/**
 * Split streaming tutor text into speakable chunks so TTS can start on the first sentence
 * while the rest of the reply is still arriving.
 */

/** Chunks shorter than this are held back and merged with the next sentence (fewer TTS calls). */
export const MIN_CHUNK_CHARS = 40

// Sentence end: . ! ? … (optionally followed by closing quotes/brackets) then whitespace, or a blank line.
const BOUNDARY = /[.!?…]+["'”’)\]]*\s+|\n\s*\n/g

/**
 * Take complete chunks from `text` starting at `from`.
 * When `final` is true the remaining tail is flushed as the last chunk.
 * Returns the chunks and the index to resume from next time.
 */
export function takeSpeakableChunks(
  text: string,
  from: number,
  final: boolean
): { chunks: string[]; nextIndex: number } {
  const chunks: string[] = []
  let start = from
  let pendingEnd = from

  BOUNDARY.lastIndex = from
  let m: RegExpExecArray | null
  while ((m = BOUNDARY.exec(text))) {
    pendingEnd = m.index + m[0].length
    const candidate = text.slice(start, pendingEnd).trim()
    if (candidate.length >= MIN_CHUNK_CHARS) {
      chunks.push(candidate)
      start = pendingEnd
    }
  }

  if (final) {
    const tail = text.slice(start).trim()
    if (tail) chunks.push(tail)
    return { chunks, nextIndex: text.length }
  }
  return { chunks, nextIndex: start }
}
