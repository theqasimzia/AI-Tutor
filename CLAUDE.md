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
- `src/app/actions/*`: mutations as server actions, validated with Zod schemas from `src/lib/validations` (including CUID checks on ids).
- **Every exported function in a `"use server"` file is a public endpoint.** Start each one with a guard from `src/lib/auth-guards.ts` (`requireSession`, `requireAdmin`, `requireStudentAccess`, `requireSelfOrAdmin`). Server-only helpers that must not be callable from the browser (`src/lib/ai/rag.ts`, `src/lib/learning/service.ts`, `src/lib/reports/*`, `src/lib/notifications/*`) deliberately have no `"use server"`.
- `rate-limit.ts` is an in-memory limiter used on login/signup, chat (30/min), TTS (120/min) and on-demand reports.
- `src/lib/prisma.ts`: the Prisma singleton. Runtime uses `DATABASE_URL` (pgbouncer pooled), while migrations and scripts use `DIRECT_URL`.

**AI tutor engine** (`src/lib/ai/`, `src/app/api/tutor/chat/route.ts`):
- The lesson page (`src/app/lesson/[id]/page.tsx`) uses `useChat` with a `DefaultChatTransport` posting to `/api/tutor/chat`, sending `studentId`, `lessonId` and `sessionId`. The route returns the session id in the `X-Session-Id` header.
- The route creates or loads a `TutorSession` (rejecting one that belongs to another student), saves the child's message, and computes live signals: engagement (`lib/learning/engagement.ts`), session accuracy, adaptive difficulty, topics due for review, and the session limits (`AI_CONFIG`; soft wrap-up, then 429). These go into the system prompt (`system-prompt.ts`) along with interests, grade, mastery and RAG context. It then streams `streamText` with `buildTutorTools(enabledGames)`.
- Model routing: `AI_CONFIG.models.primary` (gpt-4o) is used for early turns and the TEACHING phase, and `fast` (gpt-4o-mini) for the rest. Models can be overridden with the `AI_MODEL_*` env vars.
- `tools.ts` tools (`generate_quiz`, `launch_game`, `update_mastery`, `record_interests`, `end_session`) have no `execute` function. The client (`onToolCall` in the lesson page) renders them and replies with `addToolOutput`; every tool needs a client branch, or the chat stalls. Server-side effects run in the route's `onFinish`: `update_mastery` sets the Bloom level and confidence, `record_interests` merges interests and snapshots them, and `end_session` saves the summary, awards XP, calls `completeLesson` and notifies the parent. New tool side effects belong there too.
- Graded results are recorded by the client through `app/actions/learning-actions.ts` (`recordQuizAnswer`, `recordGameResult`), not by the model. `lib/learning/service.ts` writes a `LearningEvent` and updates `TopicMastery` attempts and confidence plus the SM-2 schedule (`spaced-repetition.ts`) and the session `difficulty` (`difficulty.ts`). `update_mastery` does not count attempts, which avoids double counting.
- RAG (`rag.ts`) stores embeddings (`text-embedding-3-small`, 1536 dimensions) in `ContentEmbedding.embedding vector(1536)`. That column is `Unsupported` in Prisma, so reads and writes go through `$executeRawUnsafe` / `$queryRawUnsafe`. RAG is skipped when the table is empty.
- Content sources: PDFs in `content/` are chunked by `scripts/lib/chunk-text.ts` and ingested by `scripts/ingest-pdfs.ts`. `scripts/seed-content.ts` seeds non-PDF content. `src/lib/lesson-content.ts` and `src/lib/curriculum.ts` hold static fallback lesson and curriculum data.

**Games** (`src/lib/games/registry.ts`, `src/components/games/`): the registry is the single list of templates. `launch_game` is generated from the enabled ones (`GameTemplateSetting` rows; admins toggle them at `/admin/games`). To add a game, add a registry entry and a component in `GAME_COMPONENTS`; the type forces you to do both. All templates share the `{ question, answer, distractors? }` item shape, and `sanitize.ts` repairs or rejects AI content before `GameRunner` renders it.

**Parent analytics, reports and notifications.**
- `lib/queries/analytics.ts` feeds `/parent/children` (Bloom levels, a topic×week heatmap, the interest timeline, sessions).
- `lib/reports/weekly.ts` builds `ParentReport`s: stats plus a gpt-4o-mini narrative, with a template fallback. Reports are idempotent per (student, weekStart); weeks start Monday 00:00 UTC (`reports/dates.ts`).
- Vercel Cron (`vercel.json`) calls `/api/cron/weekly-reports` and `/api/cron/review-reminders` with `Authorization: Bearer $CRON_SECRET`. Without `CRON_SECRET` the cron endpoints refuse everything.
- `lib/notifications/events.ts` creates in-app `Notification`s, respecting the `User.weeklyReports` and `User.sessionAlerts` preferences. The parent header bell polls `getMyNotifications`.

**Voice and avatar.**
- `/api/tutor/speech` uses Azure Speech through `src/lib/voice/azure-tts.ts`. It returns mp3 by default. With `visemes: true` it returns JSON `{ audio: base64, visemes: [{ t, id }] }` from the Speech SDK; the REST API doesn't emit visemes. `voice` must be one of the avatar voices in `src/lib/avatars.ts` (or `AZURE_TTS_VOICE`).
- `useTutorVoice` (`src/lib/voice/use-tutor-voice.ts`) is the single ordered playback queue. `enqueue` streams a reply sentence by sentence while it's generated (`sentences.ts`), and `speak` replaces whatever is playing. Its `getMouth()` turns Azure viseme IDs into an `{ open, wide, round }` mouth pose (`visemes.ts`), which the R3F avatar samples each frame. If Azure fails, each chunk falls back to browser `speechSynthesis`.
- `useSpeechRecognition` is the child's mic input (Web Speech API, en-GB).
- Avatars are identified by id in `Student.avatar`; keep the ids stable. If `public/avatars/<id>.glb` exists, `gltf-character.tsx` renders it and drives Oculus/RPM or ARKit morph targets (`morph-targets.ts`). Otherwise the procedural head is used. The R3F component must be loaded with `next/dynamic` and `ssr: false`.
- The CSP in `next.config.ts` must allow `media-src blob:` for audio playback.

**UI.** `src/components/ui/*` holds shadcn-style Radix primitives (excluded from coverage). Each role area has a `*-layout-shell.tsx` client shell wrapped by its server `layout.tsx`.

## Environment

See `.env.example`. The app needs `DATABASE_URL`, `DIRECT_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` and `OPENAI_API_KEY`, plus the Azure Speech keys for TTS and `CRON_SECRET` for scheduled jobs. The pgvector extension is created in the `ai_tutor_features` migration.

**Schema changes:** Vercel's build does not run migrations. Apply them (`npm run db:migrate`) before deploying code that depends on them. To write a migration without a shadow database, diff the live DB against the schema: `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`. Keep `schema.prisma` comments ASCII; an em-dash breaks `prisma generate` with "Invalid character".
