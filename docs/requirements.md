# Requirements

Wau turns lecture notes and past papers into a course map, short lessons and mock exams. It
remembers each student's weak spots and fits the next lesson to them.

The main goal is real understanding of the subject. Passing the exam comes second and must still
happen, which is why practice follows the past papers.

Wau covers conceptual and language courses. Courses examined mainly by calculation or proof are out
of scope, and the app says so when a course is created.

## Principles

These settle every trade-off. The evidence is in [research](research.md).

1. **A coach, not a toolbox.** Wau decides what comes next.
2. **The student does the thinking.** Every step asks for a guess, a recall or an explanation before
   it shows content. Wau has no summarise button and no chat that hands out answers.
3. **Why before what.** The big problem comes first, then why each concept matters, then the detail.
4. **Honest confidence.** Mastery rises only through unaided recall and teach-back.
5. **Every plan breaks even**, even for its heaviest user.

## Users

| Student                  | Situation                                               | Needs                                               |
| ------------------------ | ------------------------------------------------------- | --------------------------------------------------- |
| Aina, Year 2 business    | Finals in three weeks, five courses, studies on the LRT | To know what matters and use five-minute gaps       |
| Wei Jie, Year 1 Japanese | Weekly quizzes, a final with translation                | Vocabulary that sticks, practice in the exam format |
| A student who codes      | Has an AI key already                                   | Unlimited use without paying for hosted AI          |

The path they take is drawn in the [student flow](diagrams/student-flow.drawio.svg).

## Functional requirements

Priority is **M** for must, **S** for should and **C** for could.

### Accounts

| ID    | Requirement                                              | P   |
| ----- | -------------------------------------------------------- | --- |
| FR-01 | A student signs up and signs in with email and password. | M   |
| FR-02 | Sessions use an HTTP-only cookie and last 30 days.       | M   |
| FR-03 | A student can delete their account and all its data.     | M   |

### Courses and files

| ID    | Requirement                                                                      | P   |
| ----- | -------------------------------------------------------------------------------- | --- |
| FR-10 | A course has a title, a type (conceptual or language) and an optional exam date. | M   |
| FR-11 | The create screen says calculation and proof courses are not supported.          | M   |
| FR-12 | Each uploaded file is marked as lecture notes or past paper.                     | M   |
| FR-13 | Files can be PDF with a text layer, DOCX, TXT or Markdown, up to 20 MB each.     | M   |
| FR-14 | Wau extracts the text and shows the page or character count.                     | M   |
| FR-15 | A file with no text, such as a scanned PDF, is rejected with the reason.         | M   |
| FR-16 | Today and Courses lead a new student to their first course.                      | M   |

### Course map

| ID    | Requirement                                                                                                                             | P   |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------- | --- |
| FR-20 | Wau builds a map from the notes with the big problem, up to 8 modules and up to 8 concepts in each.                                     | M   |
| FR-21 | Each concept has a title, why it matters, a hook question and its source section.                                                       | M   |
| FR-22 | Each concept stores how many past papers mention it and a weight from 0 to 1. The map and Today show the count in words.                | M   |
| FR-23 | The map shows the big problem, then modules, then concepts with their paper count and mastery.                                          | M   |
| FR-24 | The build runs in the background, shows progress and survives leaving the screen.                                                       | M   |
| FR-25 | Adding files later rebuilds the map and keeps progress on concepts with the same title. The API does this, but no screen offers it yet. | C   |
| FR-26 | A share code gives a classmate their own copy of the map, bites and questions. It uses no course build and never shares files.          | M   |

### Bites

| ID    | Requirement                                                                               | P   |
| ----- | ----------------------------------------------------------------------------------------- | --- |
| FR-30 | A bite is written when a concept is first opened, then stored.                            | M   |
| FR-31 | It starts with the hook question. The student guesses or skips.                           | M   |
| FR-32 | It has a reel of 4 to 6 scenes, each with up to 8 words of headline and 20 words of text. | M   |
| FR-33 | A reel can be paused, replayed, stepped through and read aloud by the device.             | S   |
| FR-34 | It has a short text of up to 120 words.                                                   | M   |
| FR-35 | It ends with a question, marked at once, that later reviews can reuse.                    | M   |
| FR-36 | Language courses use example sentences and contrasts in usage.                            | M   |
| FR-37 | Next bite opens the next unstudied concept in map order.                                  | M   |
| FR-38 | A student can report a bite or question. Reported questions leave reviews and exams.      | M   |

### Teach-back

| ID    | Requirement                                                                                                             | P   |
| ----- | ----------------------------------------------------------------------------------------------------------------------- | --- |
| FR-40 | After a bite the student can explain the concept in their own words.                                                    | M   |
| FR-41 | Wau scores it from 0 to 10, lists what is missing and gives short feedback. A score under 6 adds a weak spot to memory. | M   |

### Mock exams

| ID    | Requirement                                                                                                                    | P   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------ | --- |
| FR-50 | Quick quiz has 5 questions in 5 minutes, midterm 15 in 30 and final 25 in 60. Offline mode gives fewer when the notes run out. | M   |
| FR-51 | Questions follow the past papers' style and favour high-weight and weak concepts.                                              | M   |
| FR-52 | All courses use multiple choice and short answers. Language courses add fill-in-the-blank and translation.                     | M   |
| FR-53 | Multiple choice and fill-in-the-blank are marked locally. AI marks the rest by rubric, hosted AI only if credits paid for it.  | M   |
| FR-54 | Results show the score, then each wrong answer with its reason.                                                                | M   |
| FR-55 | Fix explains one mistake and asks a new question on the same concept. Fix all runs through every mistake.                      | M   |
| FR-56 | A timer shows the time left and submits the exam at zero.                                                                      | S   |
| FR-57 | An unfinished exam is saved and can be resumed or abandoned.                                                                   | S   |

### Memory and review

| ID    | Requirement                                                                                         | P   |
| ----- | --------------------------------------------------------------------------------------------------- | --- |
| FR-60 | Each wrong answer and weak teach-back adds a weak spot to that course's memory.                     | M   |
| FR-61 | A weak spot is resolved after two later correct answers on the concept.                             | M   |
| FR-62 | Every generation request includes open weak spots and strengths.                                    | M   |
| FR-63 | Each studied concept has a review date. A right answer moves it out and a wrong one brings it back. | M   |
| FR-64 | Each concept has a mastery from 0 to 1, shown on the map.                                           | M   |
| FR-65 | A student can see and delete memory entries.                                                        | M   |

### Today

| ID    | Requirement                                                                              | P   |
| ----- | ---------------------------------------------------------------------------------------- | --- |
| FR-70 | Today offers 2, 5 or 15 minutes, with 5 as the default.                                  | M   |
| FR-71 | A session takes due reviews first, then weak concepts, then new concepts by exam weight. | M   |
| FR-72 | Reviews reuse stored questions and cost nothing.                                         | M   |
| FR-73 | Today shows the days left to the nearest exam.                                           | S   |

### Plans and keys

Credit prices and caps are set in `packages/core/src/credits.ts`.

| ID    | Requirement                                                                                                 | P   |
| ----- | ----------------------------------------------------------------------------------------------------------- | --- |
| FR-80 | Plans are Free, Semester Pass and Monthly Pro.                                                              | M   |
| FR-81 | Each job has a fixed credit price. Exam prices include marking, and the cost shows before an exam starts.   | M   |
| FR-82 | Credits reset on Monday at 00:00 Malaysia time. Course builds have their own cap. Profile shows both.       | M   |
| FR-83 | A student can save a key from any provider. Generation then uses it and costs no credits.                   | M   |
| FR-84 | Saved keys are encrypted. The API never returns more than the last four characters.                         | M   |
| FR-85 | Payment takes FPX, DuitNow and e-wallets through a gateway. For now an admin endpoint records plan changes. | M   |

### Ownership

| ID    | Requirement                                                                           | P   |
| ----- | ------------------------------------------------------------------------------------- | --- |
| FR-90 | A student can export a course as a ZIP of Markdown and JSON at any time, on any plan. | M   |
| FR-91 | Downgrading or running out of credits never hides or deletes content.                 | M   |

## Quality requirements

| ID     | Requirement                                                                                                                      |
| ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| NFR-01 | Every screen works one-handed at 360 px wide.                                                                                    |
| NFR-02 | The first screen loads in under 2 seconds on 4G. A stored bite takes under 300 ms on the API.                                    |
| NFR-03 | The app meets WCAG 2.2 AA. Reels respect reduced motion and always show their text.                                              |
| NFR-04 | Uploads and AI output are untrusted. Source text is delimited in prompts, and output is checked against a schema before storage. |
| NFR-05 | Passwords are hashed with scrypt. Saved keys are encrypted with AES-256-GCM and a server secret.                                 |
| NFR-06 | Every endpoint checks that the data belongs to the signed-in student.                                                            |
| NFR-07 | The app runs without any AI key in offline draft mode.                                                                           |
| NFR-08 | Each job's AI model is set by configuration and can come from any provider.                                                      |
| NFR-09 | Code is strict TypeScript, linted, formatted and tested. Each module states its intent.                                          |
| NFR-10 | Sign-in and sign-up allow 10 tries per IP address every 10 minutes.                                                              |
| NFR-11 | Hard caps on credits and builds keep every plan at or above break-even.                                                          |
| NFR-12 | Every AI call logs its model and tokens, so real cost can be checked against the budgets.                                        |

## Navigation and screens

| ID    | Rule                                                                                            |
| ----- | ----------------------------------------------------------------------------------------------- |
| UX-01 | Three tabs only, which are Today, Courses and Profile. Every screen is within three taps.       |
| UX-02 | Each screen has one main action, at the bottom within thumb reach.                              |
| UX-03 | Every screen has its own URL, so the browser's Back button always works.                        |
| UX-04 | Leaving a session or exam keeps its place.                                                      |
| UX-05 | An empty list offers the button that fills it.                                                  |
| UX-06 | A wait of over one second says what is happening.                                               |
| UX-07 | An error says what went wrong and what to try, in one short sentence.                           |
| UX-08 | A new student reaches a first bite within three screens of signing up, using the sample course. |
| UX-09 | Body text is at least 16 px and side notes at least 12 px. Touch targets are at least 44 px.    |
| UX-10 | A screen shows only what the next decision needs. The rest folds away.                          |

## Release checks

1. With no AI key, a new student can sign up, upload notes and a past paper, and see a map.
2. A concept opens as a bite with a hook, a reel, a short text and a marked question.
3. A quick quiz can be taken and marked, and its wrong answers fixed.
4. Wrong answers appear in the next generation request.
5. Today respects the chosen length and puts due reviews first.
6. Only hosted AI is charged.
7. The export holds the map, bites, questions and answers.
8. Tests, build, types and lint all pass.
