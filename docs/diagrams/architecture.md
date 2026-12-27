# System architecture

Wau is a TypeScript monorepo with three packages. Product rules live in `packages/core`, which has
no I/O, so the same logic runs on the server, in tests and in the in-browser demo.

```mermaid
flowchart LR
    subgraph Client [Browser or phone]
        WEB[apps/web<br/>React + Vite<br/>mobile-first PWA-ready]
    end

    subgraph Server [apps/api: Node.js 22 + Hono]
        ROUTES[HTTP routes<br/>parse input, check session]
        SERVICES[Services<br/>courses, build jobs, learning,<br/>exams, memory, today, usage, export]
        JOBS[In-process job runner<br/>course map builds]
        AIGEN[AiGenerator<br/>prompts + schemas per job]
        MODELS[StructuredModel interface]
        ANTH[Anthropic adapter<br/>official SDK]
        OAIC[OpenAI-compatible adapter<br/>any vendor or local server]
        OFF[Offline generator<br/>no AI key needed]
        DB[(SQLite<br/>better-sqlite3, WAL)]
        VAULT[Key vault<br/>AES-256-GCM]
    end

    subgraph Core [packages/core: pure TypeScript]
        SCHEMAS[Schemas and normalizers]
        SCHED[Scheduler and mastery]
        PLANNER[Session planner]
        WEIGHT[Past paper weighting]
        GRADE[Local marking]
        PROMPTS[Prompts]
    end

    subgraph Providers [AI providers, chosen per job in config]
        P1[Anthropic API]
        P2[Any chat completions API<br/>hosted or local]
    end

    WEB -- JSON over HTTPS,<br/>session cookie --> ROUTES
    ROUTES --> SERVICES
    SERVICES --> JOBS
    SERVICES --> DB
    SERVICES --> VAULT
    SERVICES -- Generator interface --> AIGEN
    SERVICES -- Generator interface --> OFF
    AIGEN --> MODELS
    MODELS --> ANTH --> P1
    MODELS --> OAIC --> P2
    SERVICES -.uses.-> Core
    AIGEN -.uses.-> PROMPTS
    OFF -.uses.-> SCHEMAS
    WEB -.types and demo.-> Core
```

## Choosing the AI for a request

```mermaid
flowchart TD
    A[Student action needs AI] --> B{Student saved own key?}
    B -- Yes --> C[Their provider and model for every job<br/>mode byok, no credits]
    B -- No --> D{Server has keys for every job's provider?}
    D -- Yes --> E[Configured provider:model per job<br/>mode hosted, credits charged after success]
    D -- No --> F[Offline generator<br/>mode offline, free]
    C --> G[Answer validated with Zod, normalized, stored]
    E --> G
    F --> G
    G --> H[Usage logged per job and model]
```

## Key decisions

| Decision                                        | Why                                                                                     |
| ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| Pure core package                               | Learning rules are tested without a database or network, and reused by the demo build.  |
| Generator interface with offline implementation | The product runs end to end with no key, and tests never call a paid API.               |
| Provider-neutral model layer                    | Wau is not bound to any LLM. Each job's model is a config value.                        |
| Store generated content                         | Bites and questions are generated once and reused, so reviews cost nothing.             |
| Background build job                            | A course map can take a minute; the student can leave and come back.                    |
| SQLite first                                    | Zero setup for a solo founder; the repository code is plain SQL that ports to Postgres. |
| One process in production                       | The API also serves the built web app (`WAU_WEB_DIST`).                                 |
