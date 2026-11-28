# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

AI Tutor Academy: an LLM-powered tutoring platform for UK National Curriculum Maths/English (KS2 & KS3). Next.js 16 App Router + React 19, Prisma on PostgreSQL (Supabase, with pgvector), NextAuth v4, Vercel AI SDK v6 with OpenAI, and Azure neural TTS. `PLAN.md` holds the phased architecture roadmap (3D avatar, session state machine, and so on), and `REQUIREMENTS.md` holds the product requirements.

## Commands

```bash
npm run dev                 # dev server on :3000
npm run build               # production build
npm run lint                # ESLint (flat config, eslint.config.mjs)
npm run typecheck           # tsc --noEmit
npm test                    # Vitest, run once (jsdom; tests in src/**/*.test.ts(x))
npx vitest run src/__tests__/lib/logger.test.ts   # single test file
npx vitest run -t "name"    # tests matching a name
npm run test:e2e            # Playwright (builds and starts the app itself; chromium + mobile projects)

npm run db:migrate          # prisma migrate deploy
npm run db:seed             # tsx prisma/seed.ts (demo: admin@test.com / parent@test.com, Password123)
npm run db:studio
npm run ingest:rag          # seed-content.ts + ingest-pdfs.ts -> ContentEmbedding
npm run ingest:pdfs:replace # re-ingest PDFs under content/, deleting old "PDF:" rows first
```

`postinstall` runs `prisma generate`. CI (`.github/workflows/ci.yml`) runs lint, `tsc`, Vitest with coverage, and the build, plus E2E against Postgres 16 on pushes to main only. Prettier uses a 100-char line width, double quotes, trailing commas, and the Tailwind class-sorting plugin.

## Architecture

**Auth and roles.** `src/lib/auth.ts` sets up NextAuth with a Credentials provider (bcrypt) and JWT sessions that carry `id` and `role`. The only DB roles are `PARENT` and `ADMIN`. **Students are not users**: they are `Student` child profiles owned by a parent (`parentId`). `src/middleware.ts` does role-based redirects for `/admin`, `/parent`, `/student` and `/lesson`. Parents (and admins) reach the `/student/*` area while acting as one of their children.

**Selected student.** `src/lib/student-context.tsx` (`StudentProvider` / `useStudent`) loads the parent's children through a server action and keeps the selected child's id in localStorage. Student pages and the lesson page read `studentId` from this context. Server code must verify ownership (`student.parentId === session.user.id`), as `/api/tutor/chat` does.

**Data access layers.**
- `src/lib/queries/*`: read functions, marked `"use server"` so client components can call them.
- `src/app/actions/*`: mutations as server actions, validated with Zod schemas from `src/lib/validations` (including CUID checks on ids). `rate-limit.ts` is an in-memory limiter used on login and signup.
- `src/lib/prisma.ts`: the Prisma singleton. Runtime uses `DATABASE_URL` (pgbouncer pooled), while migrations and scripts use `DIRECT_URL`.

**AI tutor engine** (`src/lib/ai/`, `src/app/api/tutor/chat/route.ts`):
- The lesson page (`src/app/lesson/[id]/page.tsx`) uses `useChat` with a `DefaultChatTransport` posting to `/api/tutor/chat`, sending `studentId`, `lessonId` and `sessionId`. The route returns the session id in the `X-Session-Id` header.
- The route creates or loads a `TutorSession` and builds the system prompt (`system-prompt.ts`) from the student's interests, grade, `TopicMastery` rows, Bloom level and RAG context. It then streams `streamText` with `tutorTools`.
- Model routing: `AI_CONFIG.models.primary` (gpt-4o) is used for early turns and the TEACHING phase, and `fast` (gpt-4o-mini) for the rest. Models can be overridden with the `AI_MODEL_*` env vars.
- `tools.ts` tools (`generate_quiz`, `launch_game`, `update_mastery`, `end_session`) have no `execute` function. The client renders them and replies with `addToolOutput`. Their server-side effects run in the route's `onFinish`: `update_mastery` upserts `TopicMastery`, and `end_session` sets the session to WRAP_UP, awards XP and calls `completeLesson`. New tool side effects belong there too.
- RAG (`rag.ts`) stores embeddings (`text-embedding-3-small`, 1536 dimensions) in `ContentEmbedding.embedding vector(1536)`. That column is `Unsupported` in Prisma, so reads and writes go through `$executeRawUnsafe` / `$queryRawUnsafe`. RAG is skipped when the table is empty.
- Content sources: PDFs in `content/` are chunked by `scripts/lib/chunk-text.ts` and ingested by `scripts/ingest-pdfs.ts`. `scripts/seed-content.ts` seeds non-PDF content. `src/lib/lesson-content.ts` and `src/lib/curriculum.ts` hold static fallback lesson and curriculum data.

**Voice and avatar.**
- `/api/tutor/speech` uses Azure Speech through `src/lib/voice/azure-tts.ts`. It returns mp3 by default. With `visemes: true` it returns JSON `{ audio: base64, visemes: [{ t, id }] }` from the Speech SDK; the REST API doesn't emit visemes. `voice` must be one of the avatar voices in `src/lib/avatars.ts` (or `AZURE_TTS_VOICE`).
- `useTutorVoice` (`src/lib/voice/use-tutor-voice.ts`) is the single playback channel. Its `getMouth()` turns Azure viseme IDs into an `{ open, wide, round }` mouth pose (`visemes.ts`), and the R3F avatar (`src/components/avatar/tutor-avatar.tsx`) samples it each frame. If Azure fails, it falls back to browser `speechSynthesis`.
- `useSpeechRecognition` is the child's mic input (Web Speech API, en-GB).
- Avatars are procedural placeholders identified by id in `Student.avatar`. Keep the ids stable. The R3F component must be loaded with `next/dynamic` and `ssr: false`.
- The CSP in `next.config.ts` must allow `media-src blob:` for audio playback.
- `src/components/voice-tutor.tsx` is legacy and unused.

**UI.** `src/components/ui/*` holds shadcn-style Radix primitives (excluded from coverage). Each role area has a `*-layout-shell.tsx` client shell wrapped by its server `layout.tsx`.

## Environment

See `.env.example`. The app needs `DATABASE_URL`, `DIRECT_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` and `OPENAI_API_KEY`, plus the Azure Speech keys for TTS. The pgvector extension is created in the `ai_tutor_features` migration.
