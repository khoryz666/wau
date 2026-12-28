# Architecture

![System](system.drawio.svg)

Core rules live in `packages/core` and do no I/O. The server, the tests and the in-browser demo all
run the same rules.

## Choosing the AI

![Choosing the AI](choosing-ai.drawio.svg)

Credits are charged only after hosted AI succeeds. A student's own key and offline mode are free.

## Decisions

| Decision                   | Why                                                    |
| -------------------------- | ------------------------------------------------------ |
| Pure core package          | Rules are tested without a database or network         |
| Offline generator          | The product runs, and is tested, without paid calls    |
| Any AI provider            | Each job's model is a setting, not a code change       |
| Stored bites and questions | Reviews cost nothing                                   |
| Background build job       | A student can leave while a map builds                 |
| SQLite                     | No setup, one file to back up, plain SQL to move later |
| One process                | The API also serves the web app                        |
