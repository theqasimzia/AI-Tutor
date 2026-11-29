# AI Tutor Academy

Personalised AI-powered tutoring platform for UK Maths and English, aligned with the National Curriculum (KS2 & KS3).

## Features

- **AI tutor:** streaming GPT-4o lessons grounded in UK curriculum content (pgvector RAG), adapted to each child's interests, Bloom's Taxonomy level and live engagement.
- **Voice and avatar:** a 3D tutor (React Three Fiber) that lip-syncs to Azure neural voices with visemes. Replies are spoken sentence by sentence as they stream, and children can answer by voice (Web Speech API). There are six tutors to choose from, and optional GLB models go in `public/avatars/`.
- **Games:** six mini-games the tutor launches and fills with content (Number Blaster, Word Builder, Match Pairs, Fill the Gap, Sort It, Speed Quiz). Admins can switch each one on or off.
- **Adaptive learning:** per-session difficulty that follows recent accuracy, SM-2 spaced repetition with a "Time to review" queue, real-time engagement scoring, and session limits.
- **Parents:** a per-child analytics view (Bloom's levels, a strength/weakness heatmap, an interest timeline, session summaries), AI-written weekly reports, and in-app notifications.

## Tech Stack

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS 4, Radix UI primitives, Framer Motion
- **Database:** PostgreSQL via Prisma ORM (Supabase-hosted)
- **Auth:** NextAuth.js v4 (Credentials provider, JWT sessions)
- **Validation:** Zod
- **AI:** Vercel AI SDK + OpenAI (GPT-4o / 4o-mini, text-embedding-3-small)
- **Voice/3D:** Azure Speech (TTS + visemes), Web Speech API, React Three Fiber
- **Testing:** Vitest (unit) + Playwright (e2e)

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL database (or a [Supabase](https://supabase.com) project)

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy environment variables
cp .env.example .env
# Then edit .env with your database URL, NextAuth secret, etc.

# 3. Generate Prisma client
npx prisma generate

# 4. Run database migrations
npx prisma migrate deploy

# 5. Seed the database (optional — adds demo data)
npm run db:seed

# 6. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the app.

### Demo Accounts (after seeding)

| Role   | Email               | Password     |
| ------ | ------------------- | ------------ |
| Admin  | admin@test.com      | Password123  |
| Parent | parent@test.com     | Password123  |

## Available Scripts

| Command              | Description                              |
| -------------------- | ---------------------------------------- |
| `npm run dev`        | Start development server                 |
| `npm run build`      | Create production build                  |
| `npm run start`      | Start production server                  |
| `npm run lint`       | Run ESLint                               |
| `npm run typecheck`  | Run TypeScript type checking             |
| `npm test`           | Run unit tests (Vitest)                  |
| `npm run test:watch` | Run unit tests in watch mode             |
| `npm run test:coverage` | Run tests with coverage report        |
| `npm run test:e2e`   | Run end-to-end tests (Playwright)        |
| `npm run db:migrate` | Apply database migrations                |
| `npm run db:seed`    | Seed database with demo data             |
| `npm run db:studio`  | Open Prisma Studio (DB browser)          |

## Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── (auth)/             # Login & signup pages
│   ├── admin/              # Admin dashboard (role-protected)
│   ├── parent/             # Parent dashboard (role-protected)
│   ├── student/            # Student dashboard (role-protected)
│   ├── lesson/[id]/        # Individual lesson view
│   ├── privacy/            # Privacy policy
│   ├── api/                # API routes (auth, health)
│   └── actions/            # Server Actions (auth, student, parent, admin)
├── components/             # Shared UI components
│   └── ui/                 # Radix/shadcn-style primitives
├── lib/                    # Utilities, DB client, validation schemas
│   ├── auth.ts             # NextAuth configuration
│   ├── prisma.ts           # Prisma client singleton
│   ├── validations/        # Zod schemas
│   ├── queries/            # Database query functions
│   ├── logger.ts           # Structured logging
│   ├── rate-limit.ts       # In-memory rate limiter
│   └── student-context.tsx # Student selection context
├── types/                  # TypeScript type extensions
└── __tests__/              # Unit tests

prisma/
├── schema.prisma           # Database schema
├── migrations/             # Versioned SQL migrations
└── seed.ts                 # Database seeder

e2e/                        # Playwright end-to-end tests
```

## Architecture

### Authentication & Authorization

- **NextAuth.js** with Credentials provider (bcrypt password verification)
- **JWT sessions** with `role` and `id` claims
- **Middleware** (`src/middleware.ts`) enforces route protection and role-based access
- Roles: `PARENT`, `ADMIN` (Students are child profiles under parents)

### Security

- Rate limiting on login and signup endpoints
- Security headers: HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy
- Zod validation on all server actions
- CUID format validation on all entity IDs
- Password policy: 8+ chars, uppercase, lowercase, number

### Database

- PostgreSQL with Prisma ORM
- Core: User, Student, Subject, Module, Lesson, LessonProgress, Achievement, GameScore
- AI tutor: TutorSession, TutorMessage, TopicMastery (with SM-2 fields), ContentEmbedding (pgvector), LearningEvent
- Parents: ParentReport, Notification, InterestSnapshot; admin: GameTemplateSetting
- Cascading deletes on parent-child relationships
- Unique constraints on email, slug, and composite keys

## Docker

```bash
# Build and run with Docker Compose
docker compose up --build

# Or build the image directly
docker build -t tutor-academy .
docker run -p 3000:3000 --env-file .env tutor-academy
```

## Deployment

### Vercel (Recommended)

1. Push the repository to GitHub
2. Import the project in [Vercel](https://vercel.com)
3. Add environment variables in Vercel's dashboard, including `CRON_SECRET` (used by the scheduled jobs in `vercel.json`)
4. Run `npm run db:migrate` against the production database. The Vercel build does not apply migrations, so do this before deploying code that needs a schema change.
5. Deploy

Scheduled jobs (Vercel Cron): weekly parent reports every Monday at 07:00 UTC, and daily spaced-repetition reminders.

### Self-Hosted

1. Build: `npm run build`
2. Migrate: `npx prisma migrate deploy`
3. Start: `npm start`

## CI/CD

GitHub Actions workflow (`.github/workflows/ci.yml`) runs on every push and PR:

1. **Lint & Type Check** — ESLint + TypeScript
2. **Unit Tests** — Vitest with coverage
3. **Build** — Verifies the production build succeeds
4. **E2E Tests** — Playwright (on main branch pushes only)

## License

Private — All rights reserved.
