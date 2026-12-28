# Contributing

Wau is a hobby project, so bug reports, fixes and small improvements all help. Open an issue before a
large change so we can agree on it first.

## Where help is needed

- Trying real AI providers. Most testing so far used offline mode and a fake provider.
- Safari and Firefox. Only Chrome has been tried.
- Real lecture notes, above all long or oddly formatted PDFs.

## Branches

- `main` holds releases.
- `staging` is for testing before a release.
- `dev` is where work comes together.
- `feat/<short-description>` and `fix/<short-description>` hold one change each.

Changes move one way, from a feature branch to `dev`, then `staging`, then `main`.

## Setup

1. Get Node.js 22, either with `nvm install 22` or with `nix develop`. With direnv, run
   `direnv allow` once.
2. Run `npm install`.
3. Run `npm run dev` and open http://localhost:5173.

No AI key is needed. The [README](README.md#connect-an-ai-provider) covers providers.

## Project structure

```text
packages/core/src/       learning rules, schemas, prompts, offline generator (no I/O)
apps/api/src/
  routes/                parse input, call a service, return JSON
  services/              behaviour and ownership checks
  ai/                    AI providers
  db/                    schema and migrations
apps/web/src/
  pages/                 one file per screen
  components/            shared UI pieces
  lib/                   API client, session, in-browser demo
examples/                the sample course
docs/                    requirements, research, brand, diagrams
```

## Workflow

1. Branch off `dev`.
2. Make the change, with a test for any new logic.
3. Run the checks below.
4. Open a pull request against `dev`. CI runs the same checks.
5. Squash-merge once it is approved.
6. To release, open a pull request from `dev` to `staging` and test it there. Then open one from
   `staging` to `main`. Use a merge commit for both, so the history from `dev` is kept.

```bash
npm run lint
npm run format:check
npm run typecheck
npm run build
npm test
```

`npm run format` fixes formatting. `npm run build:demo -w @wau/web` builds the demo that runs without
a server.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org), one line each.

- `feat(web): let students flag a wrong question`
- `fix(core): never repeat a question within an exam`

## Conventions

- Product rules live in `packages/core` and do no I/O.
- Routes stay thin. Services check who owns every id they receive.
- AI output is untrusted. Check it against a schema before storing it.
- Every module opens with a comment that states its intent.
- An API change usually needs the same change in the demo, `apps/web/src/lib/demo.ts`.
- Screens follow the [brand guide](docs/brand.md). Keep them calm and short on words.

**Database.** Add each change as a new entry at the end of `MIGRATIONS` in
`apps/api/src/db/schema.ts`. Never edit an entry that is already there, because existing databases
have run it.

**AI providers.** Add one class that implements `StructuredModel` in `apps/api/src/ai/` and one case
in `registry.ts`.
