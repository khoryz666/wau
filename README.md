<p align="center"><img src="brand/logo-full.svg" alt="Wau" width="220"></p>

<p align="center"><strong>See the whole course. Then learn it, five minutes at a time.</strong></p>

Wau turns a university course's lecture notes and past year papers into a top-down course map,
short lessons with a hook, an animated reel and a recall check, and mock exams in the style of the
real paper. It remembers each student's weak spots and shapes every new lesson and question around
them. It is a coach, not a toolbox: one button plans the next five minutes, and it never does the
thinking for the student.

Scope: conceptual and language courses. Calculation and proof courses are out of scope.

## Documents

| Document                                             | What it covers                                                                      |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [Requirements](docs/requirements.md)                 | Principles, functional and non-functional requirements, navigation rules, audit log |
| [Research](docs/research.md)                         | How students prepare, learning science, competitors and the real gap                |
| [Business model](docs/business-model.md)             | Plans, break-even per plan, cost tiers, channels, risks                             |
| [Brand](docs/brand.md)                               | Name, logo, colour, type, voice                                                     |
| [Wireframes](docs/wireframes/README.md)              | Low-fidelity screens                                                                |
| [User flow](docs/diagrams/flow.md)                   | How a student moves through the app                                                 |
| [System architecture](docs/diagrams/architecture.md) | Packages, services and AI providers                                                 |
| [ERD](docs/diagrams/erd.md)                          | Database tables and relationships                                                   |

## Repository layout

```
apps/
  api/        Node.js 22 + Hono HTTP API, SQLite, background build jobs, AI adapters
  web/        React 19 + Vite, mobile-first web app (and an in-browser demo build)
packages/
  core/       Pure TypeScript domain logic: schemas, scheduler, planner, weighting,
              local marking, prompts and the offline generator
examples/     A sample course (notes and past papers) used for first use and tests
brand/        Logo files
docs/         Requirements, research, business model, brand, wireframes, diagrams
```

## Getting started

Requires Node.js 22 with npm. With Nix, `nix develop` (or `direnv allow`) provides both.

```bash
npm install
cp .env.example .env        # optional: every setting has a development default
npm run dev                    # API on :8787, web on :5173
```

Open http://localhost:5173, create an account and choose **Try the sample course**.

With no AI keys set, Wau runs in **offline draft mode**: it builds maps, bites and questions from
the notes with simple rules. That is enough to develop and test every screen. For real content,
set a provider key (below).

## AI providers

Wau is not bound to any LLM. Each job type names its model as `provider:model`:

| Variable       | Job                                     |
| -------------- | --------------------------------------- |
| `WAU_AI_MAP`   | Course map builds                       |
| `WAU_AI_BITES` | Bites and fixes                         |
| `WAU_AI_QUIZ`  | Quizzes and mock exams                  |
| `WAU_AI_GRADE` | Marking written answers and teach-backs |

Providers:

- `anthropic`, with `ANTHROPIC_API_KEY`.
- `openai-compatible`, for any hosted vendor, router or local server that speaks the chat
  completions format, with `OPENAI_COMPATIBLE_BASE_URL` and `OPENAI_COMPATIBLE_API_KEY`.

Unset jobs default to `anthropic:claude-opus-5-6`. Plans only break even when routine jobs use a
low-cost model; see the cost tiers in the [business model](docs/business-model.md). Students can
also save their own key from any provider on the Profile screen.

Adding a provider means one class implementing `StructuredModel` in `apps/api/src/ai/` and one
case in `registry.ts`.

## Scripts

| Command                          | What it does                                                           |
| -------------------------------- | ---------------------------------------------------------------------- |
| `npm run dev`                    | Run the API and web app with reload                                    |
| `npm test`                       | Run all tests (core, API, web)                                         |
| `npm run typecheck`              | Type-check every package                                               |
| `npm run lint`                   | ESLint across the monorepo                                             |
| `npm run format`                 | Format with Prettier                                                   |
| `npm run build`                  | Build core, API and web                                                |
| `npm run build:demo -w @wau/web` | Build the in-browser demo (no server needed) into `apps/web/dist-demo` |

## Production

```bash
npm run build
echo "WAU_SECRET=$(openssl rand -hex 32)" >> .env          # once only, then keep it
NODE_ENV=production WAU_WEB_DIST=apps/web/dist \
  node apps/api/dist/index.js                              # run from the repository root
```

One process serves the API and the web app. Serve it over HTTPS: in production the session cookie
is marked Secure. `WAU_SECRET` encrypts students' saved AI keys: if it changes, those keys are
lost and must be entered again. Behind a reverse proxy, also set `WAU_TRUST_PROXY=true`, or all
students share one sign-in limit. Back up the SQLite file at `WAU_DB_PATH`. Until a payment gateway is integrated, plans
are recorded with `POST /api/admin/plan` and the `x-admin-token` header (`WAU_ADMIN_TOKEN`).

## Code conventions

- TypeScript strict mode everywhere. Product rules live in `packages/core` and stay free of I/O.
- Every module starts with a comment stating its intent, so fixes do not drift from the design.
- Routes stay thin; services own behaviour and check ownership of every id they receive.
- AI output is untrusted: it is schema-validated, then normalized to product limits before storage.
- Commits follow Conventional Commits, one line each.
