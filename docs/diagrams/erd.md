# Database

Deleting a user or a course deletes everything below it. Columns and migrations live in
`apps/api/src/db/schema.ts`.

```
users
├── sessions
├── api_keys                 one per user, encrypted
├── usage_ledger             credits and builds spent
├── ai_usage                 tokens per AI call
└── courses
    ├── source_files         notes and past papers, as text
    ├── jobs                 map builds
    ├── memory_entries       weak spots and strengths
    ├── exams
    │   └── exam_items       questions in the exam, with drafts
    └── modules
        └── concepts
            ├── bites             one per concept
            ├── concept_progress  mastery and next review
            ├── teachbacks
            └── questions
                └── attempts      answers and their marks
```

- `courses.shared_from` records which course a shared copy came from.
- `bites.check_question_id` points to the question that ends the bite.
- `exam_items` links each exam to its questions.
- `attempts.exam_id` is empty for answers given outside an exam.
- `attempts`, `teachbacks`, `concept_progress`, `memory_entries` and `jobs` also record the user.
