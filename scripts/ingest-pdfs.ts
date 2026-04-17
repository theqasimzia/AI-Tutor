/**
 * Ingest PDF curriculum files from ./content/ into ContentEmbedding (pgvector RAG).
 *
 * Place PDFs under: content/Curriculum Framework/ (or any subfolder of content/)
 *
 * Usage:
 *   npx tsx scripts/ingest-pdfs.ts
 *   npx tsx scripts/ingest-pdfs.ts --replace   # remove old PDF rows first
 *
 * Requires: OPENAI_API_KEY, DIRECT_URL (or DATABASE_URL) in .env
 */

import "dotenv/config"
import fs from "node:fs"
import path from "node:path"
import { PrismaClient } from "@prisma/client"
import OpenAI from "openai"
import { PDFParse } from "pdf-parse"
import { chunkText } from "./lib/chunk-text"

const CONTENT_ROOT = path.join(process.cwd(), "content")

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DIRECT_URL || process.env.DATABASE_URL } },
})
const openai = new OpenAI()

const PDF_SOURCE_PREFIX = "PDF:"

function inferMeta(filePath: string): { subject: string; keyStage: string } {
  const base = path.basename(filePath).toLowerCase()
  let subject = "General"
  if (base.includes("mathematics")) subject = "Mathematics"
  else if (base.includes("english")) subject = "English"
  else if (base.includes("science")) subject = "Science"

  let keyStage = "KS2"
  if (base.includes("key stage 3")) keyStage = "KS3"
  else if (
    base.includes("key stages 1") ||
    base.includes("key stage 1") ||
    base.includes("stages 1 & 2") ||
    base.includes("stages 1 and 2")
  )
    keyStage = "KS1-2"

  return { subject, keyStage }
}

function walkPdfFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name)
    if (name.isDirectory()) out.push(...walkPdfFiles(full))
    else if (name.isFile() && name.name.toLowerCase().endsWith(".pdf"))
      out.push(full)
  }
  return out
}

async function extractPdfText(filePath: string): Promise<string> {
  const buf = fs.readFileSync(filePath)
  const parser = new PDFParse({ data: new Uint8Array(buf) })
  try {
    const result = await parser.getText()
    return result.text ?? ""
  } finally {
    await parser.destroy()
  }
}

async function embedAndInsert(
  chunks: {
    content: string
    source: string
    topic: string
    subject: string
    keyStage: string
  }[]
) {
  const BATCH = 16
  for (let i = 0; i < chunks.length; i += BATCH) {
    const batch = chunks.slice(i, i + BATCH)
    const texts = batch.map((c) => c.content)
    console.log(
      `  Embedding ${i + 1}-${Math.min(i + BATCH, chunks.length)} / ${chunks.length}...`
    )
    const res = await openai.embeddings.create({
      model: process.env.AI_EMBEDDING_MODEL || "text-embedding-3-small",
      input: texts,
    })
    for (let j = 0; j < batch.length; j++) {
      const c = batch[j]
      const vector = `[${res.data[j].embedding.join(",")}]`
      await prisma.$executeRawUnsafe(
        `INSERT INTO "ContentEmbedding" (id, content, embedding, source, topic, subject, "keyStage", "bloomLevel", "createdAt")
         VALUES (gen_random_uuid(), $1, $2::vector, $3, $4, $5, $6, $7, NOW())`,
        c.content,
        vector,
        c.source,
        c.topic,
        c.subject,
        c.keyStage,
        1
      )
    }
  }
}

async function main() {
  const replace = process.argv.includes("--replace")
  const pdfs = walkPdfFiles(CONTENT_ROOT)

  console.log("=== PDF RAG Ingest ===\n")
  console.log(`Content folder: ${CONTENT_ROOT}`)
  console.log(`Found ${pdfs.length} PDF file(s)\n`)

  if (pdfs.length === 0) {
    console.log(
      "No PDFs found. Add files under ./content/ (e.g. content/Curriculum Framework/*.pdf)"
    )
    process.exit(0)
  }

  if (replace) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "ContentEmbedding" WHERE source LIKE 'PDF:%'`
    )
    console.log("Removed prior PDF embeddings.\n")
  }

  let totalChunks = 0
  for (const pdfPath of pdfs) {
    const rel = path.relative(CONTENT_ROOT, pdfPath)
    const baseName = path.basename(pdfPath, ".pdf")
    const { subject, keyStage } = inferMeta(pdfPath)
    const source = `${PDF_SOURCE_PREFIX} ${rel}`

    console.log(`Parsing: ${rel}`)
    const raw = await extractPdfText(pdfPath)
    const normalized = raw.replace(/\r\n/g, "\n").replace(/\u0000/g, "").trim()
    if (!normalized) {
      console.log("  (no text extracted, skipping)\n")
      continue
    }

    const pieces = chunkText(normalized)
    const rows = pieces.map((content, idx) => ({
      content,
      source,
      topic:
        pieces.length > 1
          ? `${baseName} (part ${idx + 1}/${pieces.length})`
          : baseName,
      subject,
      keyStage,
    }))

    await embedAndInsert(rows)
    totalChunks += rows.length
    console.log(`  Stored ${rows.length} chunk(s)\n`)
  }

  console.log(`Done. Total new chunks: ${totalChunks}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
