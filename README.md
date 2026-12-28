<p align="center"><img src="brand/logo-full.svg" alt="Wau" width="220"></p>

Wau turns a university course's lecture notes and past papers into a course map, five-minute
lessons and mock exams. It remembers what each student gets wrong and plans the next session
around it.

It suits conceptual and language courses. Calculation and proof courses are out of scope.

## Run it

You need Node.js 22 with npm. With Nix, `nix develop` or `direnv allow` provides both.

```bash
npm install
npm run dev
```

Open http://localhost:5173, create an account and choose **Try a sample**.

Without an AI key, Wau runs in offline draft mode. It builds maps, bites and questions from the
notes with simple rules, which is enough to use and test every screen.

## Connect an AI provider

Copy `.env.example` to `.env`. Each kind of job names its model as `provider:model`.

| Variable       | Job                             |
| -------------- | ------------------------------- |
| `WAU_AI_MAP`   | Course maps                     |
| `WAU_AI_BITES` | Bites and fixes                 |
| `WAU_AI_QUIZ`  | Quizzes and exams               |
| `WAU_AI_GRADE` | Written answers and teach-backs |

| Provider            | Needs                                                     | Works with                                    |
| ------------------- | --------------------------------------------------------- | --------------------------------------------- |
| `anthropic`         | `ANTHROPIC_API_KEY`                                       | Claude models                                 |
| `openai-compatible` | `OPENAI_COMPATIBLE_BASE_URL`, `OPENAI_COMPATIBLE_API_KEY` | Any hosted or local chat completions endpoint |

Unset jobs use `anthropic:claude-opus-5-6`. That model is too expensive for routine jobs on a paid
plan, so check the [cost budgets](docs/business-model.md#cost-budgets) before launch. Students can
also save their own key on the Profile screen.

## Deploy

```bash
npm run build
echo "WAU_SECRET=$(openssl rand -hex 32)" >> .env
NODE_ENV=production WAU_WEB_DIST=apps/web/dist node apps/api/dist/index.js
```

Run the last command from the repository root. One process serves both the API and the web app.

- **Use HTTPS.** The session cookie is marked Secure in production, so sign-in fails without it.
- **Keep `WAU_SECRET`.** It encrypts students' saved AI keys. Changing it loses them.
- **Behind a reverse proxy, set `WAU_TRUST_PROXY=true`.** Otherwise all students share one sign-in
  limit.
- **Back up the SQLite file** at `WAU_DB_PATH`.
- **Run one server only.** Rate limits and in-progress jobs live in memory.

Payment is not integrated yet. Record a plan with `POST /api/admin/plan` and an `x-admin-token`
header that matches `WAU_ADMIN_TOKEN`.

## Change it

```
apps/api/        HTTP API, SQLite, build jobs, AI adapters
apps/web/        Web app, and a demo build that runs in the browser
packages/core/   Learning rules, schemas, prompts, offline generator
examples/        The sample course
brand/           Logo files
docs/            Everything listed below
```

| Command                          | Does                                    |
| -------------------------------- | --------------------------------------- |
| `npm run dev`                    | Runs the API and web app with reload    |
| `npm test`                       | Runs all tests                          |
| `npm run typecheck`              | Checks types in every package           |
| `npm run lint`                   | Runs ESLint                             |
| `npm run format`                 | Formats with Prettier                   |
| `npm run build`                  | Builds every package                    |
| `npm run build:demo -w @wau/web` | Builds the demo in `apps/web/dist-demo` |

- Product rules live in `packages/core` and do no I/O.
- Routes stay thin. Services check who owns every id they receive.
- AI output is untrusted. It is checked against a schema before it is stored.
- Every module opens with a comment that states its intent.
- Commits follow Conventional Commits, one line each.
- A new AI provider needs one class that implements `StructuredModel` in `apps/api/src/ai/` and one
  case in `registry.ts`.

## Documents

| Document                                      | Answers                                 |
| --------------------------------------------- | --------------------------------------- |
| [Requirements](docs/requirements.md)          | What must Wau do                        |
| [Research](docs/research.md)                  | Why does it work this way               |
| [Business model](docs/business-model.md)      | Who pays, and does each plan break even |
| [Brand](docs/brand.md)                        | How does it look and sound              |
| [User flow](docs/diagrams/flow.md)            | How does a student move through it      |
| [Architecture](docs/diagrams/architecture.md) | How do the parts fit together           |
| [Database](docs/diagrams/erd.md)              | What is stored                          |
| [Wireframes](docs/wireframes/README.md)       | What were the first layouts             |
