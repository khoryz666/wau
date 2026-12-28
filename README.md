<p align="center"><img src="brand/logo-full.svg" alt="Wau" width="220"></p>

Wau turns a university course's lecture notes and past papers into a course map, five-minute
lessons and mock exams. It remembers what each student gets wrong and plans the next session
around it.

> **Status:** This is a hobby project and has not been thoroughly tested. Expect bugs, and check what
> it teaches against your own notes. Do not rely on it alone for an exam.

It suits conceptual and language courses. Calculation and proof courses are out of scope.

## How it works

A student adds a course once, then studies from Today.

![Student flow](docs/diagrams/student-flow.drawio.svg)

The server picks the AI for each job, or uses offline rules when no key is set.

![System architecture](docs/diagrams/system.drawio.svg)

More diagrams are in [user flow](docs/diagrams/flow.md) and
[architecture](docs/diagrams/architecture.md).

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

Unset jobs use `anthropic:claude-opus-5-6`. It costs far more than a
small model, so pick a cheaper one for routine jobs. [Research](docs/research.md#ai-cost) has the
estimates. Students can also save their own key on the Profile screen.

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

## Contribute

Contributions are welcome, from bug reports to pull requests. Start with
[CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks and conventions.

## Documents

| Document                                      | Answers                            |
| --------------------------------------------- | ---------------------------------- |
| [Requirements](docs/requirements.md)          | What must Wau do                   |
| [Research](docs/research.md)                  | Why does it work this way          |
| [Brand](docs/brand.md)                        | How does it look and sound         |
| [User flow](docs/diagrams/flow.md)            | How does a student move through it |
| [Architecture](docs/diagrams/architecture.md) | How do the parts fit together      |
| [Database](docs/diagrams/erd.md)              | What is stored                     |
| [Wireframes](docs/wireframes/README.md)       | What were the first layouts        |

## Licence

[MIT](LICENSE)
