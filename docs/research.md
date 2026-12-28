# Research

This is the evidence behind Wau, gathered in December 2026. Each section ends with the decisions it
led to.

## How students prepare

- Effort spikes in the last two or three weeks before finals.
- Past papers are the core of finals prep in Malaysia. Libraries publish them, and students treat them
  as the guide to what will come out.
- The usual routine is to skim slides, try a past paper, look up answers and repeat. Rereading and
  highlighting dominate.
- Study happens on the bus, between classes and late at night, in minutes rather than hours.
- Many students cannot say what problem a course exists to solve, so topics feel arbitrary and fade
  after the exam.

**Decisions**

- Past papers weight the concepts and set the style of mock exams.
- A session is five minutes by default and works one-handed on a phone.
- Every course opens with its big problem, then modules, then concepts.

## Learning science

| Technique                    | Effect size (d) | Rating   |
| ---------------------------- | --------------- | -------- |
| Spacing                      | 0.85            | High     |
| Practice testing             | 0.74            | High     |
| Asking why something is true | 0.56            | Moderate |
| Self-explanation             | 0.54            | Moderate |
| Rereading                    | 0.47            | Low      |
| Highlighting                 | 0.44            | Low      |
| Summarising                  | 0.44            | Low      |

The figures come from [Donoghue and Hattie, 2021](https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2021.581216/full),
a meta-analysis of the ten techniques in Dunlosky et al. (2013). Practice testing works better with
feedback than without.

- **Curiosity is a gap in knowledge.** It peaks when a student is partly unsure. A guess sharpens it,
  and quick feedback keeps it going
  ([Educational Psychology Review](https://link.springer.com/article/10.1007/s10648-019-09497-x)).
- **Guessing first helps.** Trying a question before studying improves later learning, even when the
  guess is wrong.
- **Structure first helps.** New facts stick better when the student has seen where they belong.
- **Short units suit phones**, but they need a structure around them or learning fragments.

**Decisions**

- A bite is a hook question, a short reel, a short text and a check.
- Feedback comes at once and explains the mistake.
- Teach-back asks the student to explain the concept, then shows what was missing.
- Today serves due reviews before new material.
- Wau has no rereading or highlighting tools.

## Competitors

| Product                                    | Mock exams from your past papers                                         | Tracks weak areas                   | Top-down course structure | Daily plan that decides for you | Makes the student think first | Local price and payments             |
| ------------------------------------------ | ------------------------------------------------------------------------ | ----------------------------------- | ------------------------- | ------------------------------- | ----------------------------- | ------------------------------------ |
| Studocu (60M monthly users, 120k schools)  | Timed mocks from your uploads plus its library, MCQ, short answer, essay | Saves attempts and compares results | No                        | No                              | No                            | No, mostly free with ads and premium |
| AskSia                                     | Yes, accepts past papers, timed and sectioned                            | Yes, targeted drills                | Exam-focused outlines     | Recommends what to study next   | No                            | No                                   |
| Learnd                                     | Yes, writes new questions in your past papers' style                     | Score per topic                     | No                        | No                              | No                            | No                                   |
| ExamTeX                                    | Yes, typeset PDF mock from a past paper                                  | No, self-marked with a key          | No                        | No                              | No                            | No                                   |
| NotebookLM                                 | Short-answer practice exams                                              | No                                  | Mind maps of topics       | No                              | No                            | Free tier                            |
| Gizmo                                      | Quizzes from uploads                                                     | Spaced repetition                   | No                        | Gamified daily review           | Partly (recall before answer) | No, USD 6.99 a week student rate     |
| Quizlet, Knowt                             | Practice tests from sets                                                 | Learn mode adapts                   | No                        | No                              | Partly                        | No                                   |
| StudyFetch                                 | Practice tests                                                           | Confidence ratings                  | No                        | No                              | No                            | No, USD 19 a month                   |
| ChatGPT Study Mode, Gemini Guided Learning | On request                                                               | Within one chat                     | No                        | No                              | Yes, Socratic hints           | No                                   |

Sources: [Studocu on Tech.eu](https://tech.eu/2026/01/27/how-studocu-is-redefining-exam-prep-with-ai-and-over-50-million-documents/), [Studocu mock exam review](https://uniacco.com/blog/studocu-ai-mock-exam-tool), [AskSia test prep](https://www.asksia.ai/test-prep), [Learnd mock exams](https://www.lrnd.ai/ai-mock-exam-generator/), [ExamTeX](https://examtex.com/turn/past-papers-into-practice-exam), [NotebookLM critique, University of Michigan](https://sites.lsa.umich.edu/learningteachingconsulting/2026/03/12/a-critical-look-at-notebooklm/), [Gizmo pricing](https://frontdeskreview.com/software/ai-study-tools/gizmo.md), [Dupple comparison](https://dupple.com/learn/best-ai-study-tools), [StudyFetch review](https://tldv.io/blog/studyfetch-review/), [Quizlet pricing](https://frontdeskreview.com/software/ai-study-tools/quizlet/), [Knowt pricing](https://www.zemith.com/en/learn/knowt-pricing.md).
These claims come from product pages and reviews, not from hands-on testing.

Mock exams from past papers are not a gap. Studocu already offers them at scale, and three smaller
tools do too.

### The gap

Every tool above is a toolbox. The student still has to decide what to do next, and most tools do the
hard thinking for them. Evidence suggests this harms learning.

- **Practice scores rise and exam scores fall.** In a study of nearly 1,000 students, those who
  practised with a plain chat AI scored 48% higher in practice. They then scored 17% lower on an
  unaided exam than students without AI. Giving hints instead of answers removed the loss
  ([Wharton](https://knowledge.wharton.upenn.edu/article/without-guardrails-generative-ai-can-harm-education/)).
- **Less is remembered.** Business students who studied with ChatGPT scored 57.5% on a test 45 days
  later. Those who used notes and databases scored 68.5%
  ([PsyPost](https://www.psypost.org/chatgpt-acts-as-a-cognitive-crutch-that-weakens-memory-new-research-suggests/)).
- **Confidence is misplaced.** Students using AI rated their ability higher than it was, in the same
  Wharton study.
- **Choice overwhelms.** Reviewers call StudyFetch's dashboard overwhelming. Studocu and NotebookLM
  offer many output types and leave the plan to the student.

### Where Wau stands

Wau is a coach. It decides the next five minutes and never does the thinking.

1. **One button.** The plan comes from due reviews, weak spots and exam weight.
2. **Why before what.** The map shows why each topic matters, how often it is examined and how well
   the student knows it.
3. **Honest confidence.** Mastery needs unaided recall, so ready means ready.
4. **Local prices and payments.** Gizmo's weekly plan shows students buy short passes, but USD 6.99 a
   week is a US price.
5. **Shared maps.** A second student on the same course starts in seconds at no cost.
6. **Ownership.** Everything can be exported.

No single feature is a moat, because large players can copy any of them. Wau's defence is discipline
about what it leaves out, campus reach and the library of shared maps.

## Prices in Malaysia

- Spotify Premium Student costs RM 9.50 a month and Individual RM 17.50
  ([SoyaCincau](https://soyacincau.com/2025/08/06/spotify-premium-malaysia-subscription-price-august-2025/)).
  Students judge other subscriptions against this.
- Global study tools charge USD 8 to 25 a month, or about RM 35 to 110.
- FPX and GrabPay work through Stripe. DuitNow QR and Touch 'n Go eWallet need a local gateway such
  as HitPay ([comparison](https://hitpayapp.com/my/blog/hitpay-vs-stripe-malaysia)). Recurring billing
  on e-wallets is unreliable.

**Decisions**

- Prices are in ringgit and below a streaming subscription.
- The main product is a prepaid Semester Pass.
- Nothing renews without a reminder.

## AI cost

Prices are in USD per million tokens, from Anthropic's list in December 2026.

| Model            | Input | Output | Cache read |
| ---------------- | ----- | ------ | ---------- |
| Claude Opus 5.6  | 4.00  | 20.00  | 0.20       |
| Claude Haiku 5.5 | 0.10  | 0.50   | Not used   |

The estimates below are in USD for a course pack of 40,000 tokens, with the notes cached.

| Job                        | Opus 5.6 | Haiku 5.5  |
| -------------------------- | -------- | ---------- |
| Course map                 | 0.25     | 0.01       |
| 30 bites                   | 0.65     | 0.02       |
| Mock exam, 20 questions    | 0.09     | under 0.01 |
| Marking one written answer | 0.012    | 0.0004     |

A busy semester of 4 courses, 30 mock exams and 300 marked answers costs about USD 11 on Opus 5.6
and USD 0.30 on Haiku 5.5. The choice of model decides whether hosted AI can be sold at a student
price, which the [business model](business-model.md) works through.

**Decisions**

- Each job type has its own model, from any provider.
- Bites and questions are stored and reused.
- Heavy users can bring their own key.

## Limits

Wau covers conceptual courses such as management, law, psychology, history and ethics, and language
courses. It leaves out calculation and proof, because a model cannot reliably write and check
multi-step working from a course pack.
