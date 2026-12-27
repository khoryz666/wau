# Wau requirements

Version 1.4, 27 December 2026. Owner: hongye.

Related: [research](research.md), [business model](business-model.md), [brand](brand.md), [flow diagram](diagrams/flow.md), [architecture](diagrams/architecture.md), [ERD](diagrams/erd.md), [wireframes](wireframes/README.md).

## 1. Purpose

Wau turns a university course's lecture notes and past year papers into a top-down course map, short engaging lessons and mock exams, and remembers each student's weak spots so every new lesson and question fits them.

**Primary goal:** real understanding and interest in the subject.
**Secondary goal (must still satisfy):** students pass the exam, because practice is scoped to the past papers.

## 2. Product principles

These come from the competitor research ([research.md](research.md), section 3) and decide every trade-off.

1. **A coach, not a toolbox.** Wau decides what to do next. The student never has to choose between a dozen tools.
2. **The student does the thinking.** Every step asks the student to guess, recall or explain before showing content. There is no summarise button and no chat that hands out answers. Hints, not answers.
3. **Why before what.** The big problem first, then why each concept matters, then the detail.
4. **Honest confidence.** Mastery only rises through unaided recall and teach-back.
5. **Every plan breaks even**, even for its heaviest user.

## 3. Scope

**In scope:** conceptual courses and language courses.
**Out of scope:** courses whose exams are mainly calculation or proof. The app says so when a course is created.

## 4. Users

| Persona                           | Situation                                                  | Needs                                                            |
| --------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------- |
| Aina, Year 2 business student     | Finals in three weeks, five courses, studies on the LRT    | Know what matters, use 5-minute gaps, feel ready                 |
| Wei Jie, Year 1 Japanese elective | Weekly quizzes, a final with comprehension and translation | Vocabulary and grammar that stick, practice in the exam's format |
| Hongye, developer student         | Has his own Anthropic key                                  | Unlimited generation without paying for hosted AI                |

## 5. Core flow

1. Create a course: title, type (conceptual or language), exam date.
2. Upload lecture notes and past year papers.
3. Wau builds the **course map**: the big problem the course solves, then modules, then concepts, each weighted by how often it shows up in past papers.
4. Study through **bites**: hook question, reel, short text, recall check, teach-back.
5. Take **mock quizzes and exams** in the past papers' style. Get marked instantly with feedback.
6. **Fix** each mistake: a targeted re-explanation and a fresh question.
7. Wau saves misconceptions and strengths in the **learner memory** and uses them in every later generation.
8. The **Today** screen plans a short session from due reviews, weak concepts and new high-weight concepts.

## 6. Functional requirements

Priority: **M** must, **S** should, **C** could.

### 6.1 Accounts

| ID    | Requirement                                                | P   |
| ----- | ---------------------------------------------------------- | --- |
| FR-01 | A student signs up and signs in with email and password.   | M   |
| FR-02 | Sessions use an HTTP-only cookie and expire after 30 days. | M   |
| FR-03 | A student can delete their account and all their data.     | M   |

### 6.2 Courses and sources

| ID    | Requirement                                                                                                 | P   |
| ----- | ----------------------------------------------------------------------------------------------------------- | --- |
| FR-10 | A student creates a course with a title, type (conceptual or language) and optional exam date.              | M   |
| FR-11 | The create screen states that calculation and proof courses are not supported.                              | M   |
| FR-12 | A student uploads files to a course and marks each as lecture notes or past paper.                          | M   |
| FR-13 | Supported file types: PDF (with a text layer), DOCX, TXT and Markdown, up to 20 MB each.                    | M   |
| FR-14 | Wau extracts text from each file and shows the page or character count.                                     | M   |
| FR-15 | A file with no extractable text (for example a scanned PDF) is rejected with a clear message that says why. | M   |
| FR-16 | Today and Courses show an empty state that leads to creating the first course.                              | M   |

### 6.3 Course map

| ID    | Requirement                                                                                                                                                                                         | P   |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| FR-20 | Wau generates a course map from the notes: the big problem (one or two sentences), 3 to 8 modules, and 2 to 8 concepts per module.                                                                  | M   |
| FR-21 | Each concept has a title, why it matters, a hook question and a reference to its source section.                                                                                                    | M   |
| FR-22 | Each concept stores how many past papers mention it and an exam weight from 0 to 1 derived from that count. The map and Today show the count in words, for example "In 4 of 5 past papers".         | M   |
| FR-23 | The map screen shows the big problem first, then modules, then concepts with weight and mastery.                                                                                                    | M   |
| FR-24 | Map generation runs as a background job. The screen shows progress and can be left and resumed.                                                                                                     | M   |
| FR-25 | Adding files after a map exists offers a rebuild that keeps progress for concepts with the same title.                                                                                              | C   |
| FR-26 | A student can share a course map as a short code. A classmate who enters the code gets their own copy of the map, bites and questions, without using a course build. Source files are never shared. | M   |

### 6.4 Bites

| ID    | Requirement                                                                                                                                                  | P   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --- |
| FR-30 | A bite is generated for a concept when the student first opens it, then stored.                                                                              | M   |
| FR-31 | A bite starts with the hook question. The student guesses before seeing the content, or skips the guess.                                                     | M   |
| FR-32 | A bite has a reel of 4 to 6 animated scenes, each with a headline of at most 8 words and a line of at most 20 words.                                         | M   |
| FR-33 | Reels can be narrated with the device's speech engine and can be paused, replayed and stepped through by hand.                                               | S   |
| FR-34 | A bite has a short text of at most 120 words.                                                                                                                | M   |
| FR-35 | A bite ends with a recall check question, marked immediately with an explanation. The check joins the course's question bank so it can be reused in reviews. | M   |
| FR-36 | Language courses use example sentences and usage contrasts in reels and checks.                                                                              | M   |
| FR-37 | Next bite opens the next unstudied concept in map order.                                                                                                     | M   |
| FR-38 | A student can flag a bite or question as wrong. Flagged questions leave reviews and exams.                                                                   | M   |

### 6.5 Teach-back

| ID    | Requirement                                                                                                                                                             | P   |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| FR-40 | After a bite the student can explain the concept in their own words.                                                                                                    | M   |
| FR-41 | Wau scores the explanation from 0 to 10 against the source, lists missing or wrong points, and gives one-line feedback. A score under 6 adds a misconception to memory. | M   |

### 6.6 Mock quizzes and exams

| ID    | Requirement                                                                                                                                   | P   |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| FR-50 | Three formats: quick quiz (5 questions, 5 minutes), midterm (15 questions, 30 minutes), final (25 questions, 60 minutes).                     | M   |
| FR-51 | Questions follow the style of the past papers and favour high-weight and weak concepts.                                                       | M   |
| FR-52 | Question types: multiple choice and short answer for all courses; cloze and translation for language courses.                                 | M   |
| FR-53 | Multiple choice and cloze are marked locally. Short answer and translation are marked by the AI against a rubric.                             | M   |
| FR-54 | Results show the score, each question's feedback and the misconception behind each wrong answer.                                              | M   |
| FR-55 | Each wrong answer has a Fix action that gives a targeted re-explanation and one new question on the same concept. Results also offer Fix all. | M   |
| FR-56 | A timer shows remaining time. Time running out submits the exam.                                                                              | S   |
| FR-57 | An unfinished exam is saved and can be resumed or abandoned.                                                                                  | S   |

### 6.7 Learner memory and spaced review

| ID    | Requirement                                                                                                                | P   |
| ----- | -------------------------------------------------------------------------------------------------------------------------- | --- |
| FR-60 | Each wrong answer and weak teach-back adds a misconception to the learner memory for that course.                          | M   |
| FR-61 | A misconception is marked resolved after two later correct answers on that concept.                                        | M   |
| FR-62 | Every generation request includes the course's unresolved misconceptions and strengths.                                    | M   |
| FR-63 | Each studied concept has a review schedule (spaced repetition). Correct recall lengthens the interval; a miss shortens it. | M   |
| FR-64 | Each concept has a mastery level from 0 to 1 shown on the map.                                                             | M   |
| FR-65 | A student can view and delete memory entries.                                                                              | M   |

### 6.8 Today

| ID    | Requirement                                                                                   | P   |
| ----- | --------------------------------------------------------------------------------------------- | --- |
| FR-70 | Today offers a session of 2, 5 or 15 minutes, 5 by default.                                   | M   |
| FR-71 | A session fills with due reviews first, then weak concepts, then new concepts by exam weight. | M   |
| FR-72 | Reviews use stored questions and cost no credits.                                             | M   |
| FR-73 | Today shows days left to the nearest exam.                                                    | S   |

### 6.9 Plans, credits and BYOK

| ID    | Requirement                                                                                                                                                                                                                                                    | P   |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| FR-80 | Plans: Free, Semester Pass, Monthly Pro.                                                                                                                                                                                                                       | M   |
| FR-81 | Credit prices: bite 1, quick quiz 3, midterm 8, final 12, teach-back 1, fix 1. Exam prices include marking. The cost is shown on the button before the student starts.                                                                                         | M   |
| FR-82 | Weekly credits: Free 40, paid plans 300, reset Monday 00:00 Malaysia time. Course builds are counted separately: Free 1 per 4 months, Semester Pass 8 per pass, Monthly Pro 2 per month. Balances and the next reset are always visible on the profile screen. | M   |
| FR-83 | A student can save their own Anthropic API key. With a key saved, generation uses it and costs no credits.                                                                                                                                                     | M   |
| FR-84 | Saved keys are encrypted at rest and never returned by the API; only the last four characters are shown.                                                                                                                                                       | M   |
| FR-85 | Payment uses a gateway with FPX, DuitNow and e-wallets. This release records plan changes through an admin endpoint; gateway integration is a later release.                                                                                                   | M   |

### 6.10 Ownership

| ID    | Requirement                                                                                                  | P   |
| ----- | ------------------------------------------------------------------------------------------------------------ | --- |
| FR-90 | A student can export everything for a course as one ZIP of Markdown and JSON files at any time, on any plan. | M   |
| FR-91 | Downgrading or running out of credits never hides or deletes generated content.                              | M   |

## 7. Non-functional requirements

| ID     | Requirement                                                                                                                                                                                                 |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NFR-01 | Mobile first. Every screen works at 360 px wide, one-handed, with touch targets of at least 44 px.                                                                                                          |
| NFR-02 | First screen loads in under 2 seconds on 4G. Opening a stored bite takes under 300 ms on the API.                                                                                                           |
| NFR-03 | WCAG 2.2 AA: contrast, focus states, labels. Reels respect reduced motion and always have text.                                                                                                             |
| NFR-04 | Uploaded text and AI output are untrusted. Source text is sent to the model inside delimiters with an instruction to treat it as material only. All AI output is validated against a schema before storage. |
| NFR-05 | Passwords are hashed with scrypt. API keys are encrypted with AES-256-GCM using a server secret.                                                                                                            |
| NFR-06 | Every endpoint checks that the requested course belongs to the signed-in student.                                                                                                                           |
| NFR-07 | The app runs without any AI key in an offline draft mode that builds maps, bites and questions from the notes with simple rules. Used for development, tests and demos.                                     |
| NFR-08 | The AI model for each job type is set by configuration.                                                                                                                                                     |
| NFR-09 | Code is TypeScript in strict mode, linted, formatted and tested. Each module states its intent in a header comment.                                                                                         |
| NFR-10 | Sign-in and sign-up are rate limited per IP address to slow password guessing.                                                                                                                              |
| NFR-11 | Hard caps on credits and builds keep every plan at or above break-even for its heaviest possible user.                                                                                                      |

## 8. Technology

| Layer        | Choice                                     | Why                                                                                             |
| ------------ | ------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Language     | TypeScript everywhere                      | One language across web, API and domain logic; the founder writes TypeScript daily.             |
| Monorepo     | npm workspaces                             | Ships with Node.js, nothing extra to install.                                                   |
| Domain       | `packages/core`, no I/O                    | Scheduler, weighting, session planning, prompts and schemas are pure and easy to test.          |
| API          | Hono on Node.js 22                         | Small, typed, Web-standard requests; testable without a network.                                |
| Database     | SQLite through better-sqlite3              | Zero setup, fast, one file to back up. The repository layer keeps a move to Postgres contained. |
| AI           | Anthropic SDK, structured outputs with Zod | Schema-validated output, prompt caching for notes, per-job model and effort.                    |
| Web          | React 19, Vite, React Router               | Mature, fast dev loop, installable as a PWA later.                                              |
| Tests        | Vitest                                     | Same runner for every package.                                                                  |
| File parsing | unpdf, mammoth                             | Pure JavaScript, no native tools needed.                                                        |

## 9. Acceptance criteria for this release

1. A new student can sign up, create a course, upload notes and a past paper, and see a course map, in offline draft mode with no AI key.
2. Opening a concept shows a bite with a hook, a playable reel, short text and a marked check.
3. A quick quiz can be generated, taken and marked, and wrong answers can be fixed.
4. Wrong answers create memory entries that appear in the next generation request.
5. Today builds a session that respects the chosen length and puts due reviews first.
6. Credits are charged for hosted AI only, never for BYOK or offline mode.
7. Export returns a ZIP containing the course map, bites, questions and attempts.
8. All tests pass, the TypeScript build is clean and lint passes.

## 10. Navigation and UX

Navigation is part of the requirements, not decoration. The rules below are checked in the UX audit before release.

| ID    | Rule                                                                                                                         |
| ----- | ---------------------------------------------------------------------------------------------------------------------------- |
| UX-01 | Three tabs only: Today, Courses, Profile. Every screen is at most three taps from a tab.                                     |
| UX-02 | Each screen has one primary action, placed at the bottom within thumb reach.                                                 |
| UX-03 | A visible Back control on every screen below a tab, and the browser Back button always works (every screen has its own URL). |
| UX-04 | Leaving any flow keeps progress. Coming back resumes at the same step.                                                       |
| UX-05 | Every list has an empty state that says what to do next and offers the button to do it.                                      |
| UX-06 | Every wait over one second shows what is happening in words, not only a spinner.                                             |
| UX-07 | Errors say what went wrong and what to try, in one short sentence.                                                           |
| UX-08 | New students reach their first bite within three screens of signing up, using the example course if they have no files yet.  |
| UX-09 | Text at least 16 px, touch targets at least 44 px, contrast AA.                                                              |

## 11. Audit log

### v1.1, after the wireframe walk-through

Each wireframe was walked through as Aina and as Wei Jie, checking every tap against a requirement. Gaps found and fixed:

| Gap found                                                                   | Fix                                                                   |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Today and Courses had no state for a brand new student.                     | Added FR-16, empty states.                                            |
| A scanned PDF would silently produce an empty map.                          | Added FR-15, reject files with no text and say why.                   |
| Today says "In 4 of 5 past papers", but FR-22 only stored a weight.         | FR-22 now stores the paper count too.                                 |
| The hook screen forced a guess, which blocks a tired student.               | FR-31 allows skipping.                                                |
| Reviews need stored questions, but nothing put bite checks in the bank.     | FR-35 adds checks to the question bank.                               |
| "Next bite" had no defined order.                                           | Added FR-37, map order.                                               |
| The business model promises error flagging; no requirement covered it.      | Added FR-38.                                                          |
| Teach-back showed "7 of 10" with no defined scale or memory effect.         | FR-41 defines the scale and threshold.                                |
| Results showed "Fix both"; FR-55 only had a single fix.                     | FR-55 adds Fix all.                                                   |
| Charging per marked answer during an exam would surprise students mid-exam. | FR-81 prices exams with marking included and shows the cost up front. |
| Memory transparency is key for trust, but was only a "should".              | FR-65 raised to must.                                                 |
| Leaving an exam halfway lost all answers.                                   | Added FR-57.                                                          |
| Rebuilding the map after new uploads was undefined.                         | Added FR-25 as a "could" for a later release.                         |
| Sign-in had no protection against guessing.                                 | Added NFR-10.                                                         |

### v1.2, after the deeper competitor research

| Finding                                                                                                        | Change                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Studocu, AskSia, Learnd and ExamTeX already make mock exams from past papers, so that is not a gap on its own. | Added section 2, product principles, built around the real gap: a coach that decides the plan and never thinks for the student. |
| Course builds are the most expensive job and drive worst-case cost.                                            | FR-82 counts builds separately with hard caps; weekly credits lowered from 400 to 300 so every plan breaks even (NFR-11).       |
| Students in the same course rebuild the same map.                                                              | Added FR-26, shared course maps, which also lowers cost and is the main growth loop.                                            |
| The founder asked for navigation that is easy and intuitive.                                                   | Added section 10, navigation and UX rules, and an example course for first use (UX-08).                                         |

### v1.3, after the founder asked for no dependency on any one LLM

| Finding                                                                                   | Change                                                                                                                                   |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| The AI layer was written for one vendor's SDK, and BYOK only accepted that vendor's keys. | NFR-08 now requires provider-neutral AI. FR-83 and FR-84 accept keys from any provider.                                                  |
| Break-even depended on naming specific models.                                            | Plans are priced by cost tier per job (business model), and NFR-12 logs real usage so any model choice can be checked against the tiers. |

### v1.4, UX audit of the built app

Every screen was walked through against section 10, as a new student (sample course) and as a returning one (session, exam, fixes).

| Finding                                                                                                             | Fix                                                                                           |
| ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Results showed a gold Fix button on every wrong answer plus a docked action, breaking "one primary action" (UX-02). | Item buttons are secondary; the dock holds the single primary action: Fix it now, or Fix all. |
| The course map showed a gold Resume card and a gold Continue button at once.                                        | An unfinished exam makes Resume exam the docked primary action; the card keeps only Abandon.  |
| Closing a session halfway kept the place, but nothing invited the student back (UX-04).                             | Today shows "Pick up where you left off" with progress.                                       |
| The set-up screen docked its button over the tab bar.                                                               | Set-up uses the tab layout's dock position.                                                   |
| UX-09 demanded 16 px for all text, which conflicts with the brand type scale for labels.                            | UX-09 now sets 16 px for body text and 13 px for secondary labels.                            |
