# Research

Research behind Wau, done December 2026. Each finding ends with the decision it drives.

## 1. How university students actually prepare for finals

- Most students study in bursts. Effort spikes in the last two to three weeks before finals and is thin the rest of the semester.
- Past year papers (PYQ) are the core of finals prep at Malaysian universities. Libraries publish them (for example, the University of Nottingham Malaysia keeps them on DSpace), and students treat them as the map of "what will come out".
- The common routine is: collect slides and PYQ, skim slides, attempt PYQ, look up answers, repeat. Rereading and highlighting dominate. Both are low-yield techniques (see section 2).
- Study time is scattered. It happens on the bus, between classes, in queues and late at night. Sessions are minutes long, not hours.
- Students often lack the big picture. They learn chapter by chapter and cannot say what problem the course exists to solve, so topics feel arbitrary and are forgotten after the exam.

**Decisions**

- PYQ is a first-class input, not an extra. It weights which concepts matter and sets the style of mock exams.
- The default session is five minutes. Every screen must be usable one-handed on a phone.
- Every course opens with a top-down map: the problem the course solves, then modules, then concepts.

## 2. Learning science

| Technique                                       | Effect size (d) | Source rating |
| ----------------------------------------------- | --------------- | ------------- |
| Distributed practice (spacing)                  | 0.85            | High          |
| Practice testing                                | 0.74            | High          |
| Elaborative interrogation ("why is this true?") | 0.56            | Moderate      |
| Self-explanation                                | 0.54            | Moderate      |
| Rereading                                       | 0.47            | Low           |
| Highlighting                                    | 0.44            | Low           |
| Summarization                                   | 0.44            | Low           |

From the meta-analysis of the ten techniques in Dunlosky et al. (2013), [Donoghue & Hattie, 2021](https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2021.581216/full). Practice testing _with feedback_ consistently beats practice testing alone.

Other findings that shape the product:

- **Curiosity is an information gap.** Curiosity peaks at moderate uncertainty. Guessing before seeing the answer sharpens it, and quick feedback after the guess keeps it going ([Schwartz et al. review, Educational Psychology Review](https://link.springer.com/article/10.1007/s10648-019-09497-x)). Questions that challenge common sense and links to real use make the answer feel valuable.
- **Pretesting works.** Attempting a question before studying (errorful generation) improves later learning, even when the first attempt is wrong.
- **Advance organizers.** Showing the structure of new material before details (Ausubel) gives new facts a place to attach. This is the "top-down" approach the founder asked for.
- **Microlearning.** Short, focused units suit mobile study and help attention, but they need a structure around them or learning fragments.

**Decisions**

- Each concept is a "bite": a hook question first (pretest), then a 30 to 60 second animated reel, then a short text, then a recall check.
- Feedback is immediate and explains the misconception, not only the right answer.
- A teach-back step asks the student to explain the concept in their own words (self-explanation), then shows what was missing.
- Reviews are scheduled with spacing. The Today screen always serves due reviews before new material.
- No rereading or highlighting features. They feel productive and are not.

## 3. Competitors

A second, deeper pass in December 2026 looked specifically for tools that already do what Wau plans: mock exams from past papers, weak-spot tracking and structured lessons. Several exist, so the gap is narrower than it first looked.

### 3.1 Who does what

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

Sources: [Studocu on Tech.eu](https://tech.eu/2026/01/27/how-studocu-is-redefining-exam-prep-with-ai-and-over-50-million-documents/), [Studocu mock exam review](https://uniacco.com/blog/studocu-ai-mock-exam-tool), [AskSia test prep](https://www.asksia.ai/test-prep), [Learnd mock exams](https://www.lrnd.ai/ai-mock-exam-generator/), [ExamTeX](https://examtex.com/turn/past-papers-into-practice-exam), [NotebookLM critique, University of Michigan](https://sites.lsa.umich.edu/learningteachingconsulting/2026/03/12/a-critical-look-at-notebooklm/), [Gizmo pricing](https://frontdeskreview.com/software/ai-study-tools/gizmo.md), [Dupple comparison](https://dupple.com/learn/best-ai-study-tools), [StudyFetch review](https://tldv.io/blog/studyfetch-review/), [Quizlet pricing](https://frontdeskreview.com/software/ai-study-tools/quizlet/), [Knowt pricing](https://www.zemith.com/en/learn/knowt-pricing.md). Claims come from product pages and reviews, not hands-on testing.

**Conclusion:** "AI mock exams from past papers" alone is not a gap. Studocu already reaches Malaysian students at scale, and three smaller tools do it well. Wau cannot win on that feature.

### 3.2 The real gap: tools that think for the student

Every tool above is a **toolbox**: summarise, chat, flashcards, podcast, quiz. The student must decide what to do next, and most tools do the hard thinking for them. Evidence that this harms learning:

- **AI help raises practice scores and lowers exam scores.** In a study of nearly 1,000 students, those who practised with a plain chat AI scored 48% higher in practice but 17% lower on an unaided exam than students without AI. A version that gave hints instead of answers removed the loss ([Wharton, Bastani et al.](https://knowledge.wharton.upenn.edu/article/without-guardrails-generative-ai-can-harm-education/)).
- **AI users remember less.** Business undergraduates who studied with ChatGPT scored 57.5% on a retention test 45 days later, against 68.5% for those using notes and databases, even after adjusting for study time ([PsyPost on Barcaui's study](https://www.psypost.org/chatgpt-acts-as-a-cognitive-crutch-that-weakens-memory-new-research-suggests/)).
- **Overconfidence.** Students using AI rated their own ability higher than it was, high achievers included (same Wharton study).
- **Overwhelm.** StudyFetch's dashboard is described as overwhelming, with tutorials buried; Studocu and NotebookLM offer a dozen output types and leave the plan to the student.

**Wau's position:** a **coach, not a toolbox**. It decides the next five minutes for you, and it never does the thinking for you.

### 3.3 How Wau stands out

1. **It decides, you think.** One Start button. The plan comes from due reviews, weak spots and exam weight. Every step asks the student to guess, recall or explain before showing anything. No summarise button, no answer-on-demand chat.
2. **Why before what.** Every course opens with the problem it exists to solve; every concept opens with a hook question. NotebookLM's mind maps organise topics; Wau's map also says why each topic matters, how often it is examined and how well you know it.
3. **Honest confidence.** Mastery only rises through unaided recall and teach-back, so "ready" means ready. This directly targets the overconfidence finding.
4. **Built for how Malaysian students pay and study.** Prices in ringgit below a streaming subscription, a prepaid Semester Pass that works with FPX and e-wallets, and exam-season timing. Gizmo's weekly "cramming" plan shows students will pay for short passes, but at USD 6.99 a week it is priced for the US.
5. **Shared course maps.** Students in the same course at the same university can reuse one course map (generated content only, never the source files). The second student starts in seconds, and the map costs nothing to rebuild. This is also the main growth loop.
6. **You own it.** Export everything any time; downgrading deletes nothing.

**What is not a moat:** any single feature. Large players can copy features. Wau's defence is product discipline (refusing to add toolbox features that feel productive and are not), campus distribution, and the shared map library per university course.

## 4. Pricing context in Malaysia

- Spotify Premium Student costs RM 9.50 a month and Individual RM 17.50 after the August 2025 increase ([SoyaCincau](https://soyacincau.com/2025/08/06/spotify-premium-malaysia-subscription-price-august-2025/)). This is the mental anchor for a student subscription.
- Global study tools charge USD 8 to 25 a month (about RM 35 to 110), which is far above what most Malaysian students will pay.
- Students need local payment methods. FPX and GrabPay work through Stripe and local gateways; DuitNow QR and Touch 'n Go eWallet need a local gateway such as HitPay ([HitPay vs Stripe](https://hitpayapp.com/my/blog/hitpay-vs-stripe-malaysia)). Recurring billing on e-wallets is unreliable, so prepaid passes fit better than auto-renewing subscriptions.

**Decisions**

- Price in ringgit, below a streaming subscription.
- Sell a prepaid Semester Pass as the main paid product. It matches how students study (in exam seasons) and avoids failed renewals on e-wallets.
- Never auto-renew without a reminder.

## 5. AI cost

Prices per million tokens (input / output), from Anthropic's published list, December 2026:

| Model            | Input | Output | Cache read            |
| ---------------- | ----- | ------ | --------------------- |
| Claude Opus 5.6  | 4.00  | 20.00  | 0.20                  |
| Claude Haiku 5.5 | 0.10  | 0.50   | not used in estimates |

Estimated cost per job with a 40k-token course pack, using prompt caching for the notes:

| Job                          | Opus 5.6    | Haiku 5.5    |
| ---------------------------- | ----------- | ------------ |
| Course map                   | about 0.25  | about 0.01   |
| 30 bites                     | about 0.65  | about 0.02   |
| One mock exam (20 questions) | about 0.09  | under 0.01   |
| Grade one written answer     | about 0.012 | about 0.0004 |

A busy student in one semester (4 courses, 30 mock exams, 300 graded answers) costs about USD 11 on Opus 5.6 and about USD 0.30 on Haiku 5.5. The model choice decides whether hosted AI can be sold at a student price. See [business-model.md](business-model.md).

**Decisions**

- The model is configured per job type, from any provider, so cheap jobs (grading, quizzes) and quality jobs (course map) can use different models. Wau is not bound to any LLM.
- Generated content is stored and reused. Reviews and repeat quizzes from stored items cost nothing.
- BYOK lets heavy users pay the AI provider directly.

## 6. Scope limits

Wau supports conceptual courses (for example management, law, psychology, biology theory, history, ethics) and language courses (vocabulary, grammar, comprehension, translation). It does not support courses whose exams are mainly calculation or proofs, because a course pack cannot reliably generate and check multi-step working. The course setup screen states this plainly.
