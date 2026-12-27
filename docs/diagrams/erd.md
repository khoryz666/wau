# Entity relationship diagram

Every table cascades from `users` or `courses`, so deleting an account or a course removes
everything under it (FR-03). Migrations live in `apps/api/src/db/schema.ts`.

```mermaid
erDiagram
    users ||--o{ sessions : "signs in with"
    users ||--o| api_keys : "may save"
    users ||--o{ courses : owns
    users ||--o{ attempts : makes
    users ||--o{ teachbacks : writes
    users ||--o{ concept_progress : has
    users ||--o{ memory_entries : "is remembered by"
    users ||--o{ jobs : starts
    users ||--o{ usage_ledger : spends
    users ||--o{ ai_usage : "generates"

    courses ||--o{ source_files : "built from"
    courses ||--o{ modules : contains
    courses ||--o{ concepts : contains
    courses ||--o{ questions : "has bank of"
    courses ||--o{ exams : "is tested by"
    courses ||--o{ memory_entries : scopes
    courses ||--o{ jobs : "is built by"
    courses |o--o{ courses : "shared_from"

    modules ||--o{ concepts : groups
    concepts ||--o| bites : "taught by"
    concepts ||--o{ questions : "checked by"
    concepts ||--o{ concept_progress : "tracked by"
    concepts ||--o{ teachbacks : "explained in"
    bites ||--|| questions : "check question"

    exams ||--o{ exam_items : lists
    questions ||--o{ exam_items : "appears in"
    questions ||--o{ attempts : "answered in"
    exams ||--o{ attempts : collects

    users {
        text id PK
        text email UK
        text password_hash
        text display_name
        text plan "free, semester, monthly"
        text plan_expires_at
        text created_at
    }
    sessions {
        text token_hash PK
        text user_id FK
        text expires_at
    }
    api_keys {
        text user_id PK, FK
        text provider "anthropic, openai-compatible"
        blob ciphertext
        blob iv
        blob tag
        text last4
        text base_url
        text model
    }
    courses {
        text id PK
        text user_id FK
        text title
        text kind "conceptual, language"
        text exam_date
        text big_problem
        text share_code UK
        text shared_from
    }
    source_files {
        text id PK
        text course_id FK
        text kind "notes, past_paper"
        text filename
        text text
        int char_count
        int page_count
    }
    modules {
        text id PK
        text course_id FK
        int position
        text title
        text summary
    }
    concepts {
        text id PK
        text course_id FK
        text module_id FK
        int position
        text title
        text why_it_matters
        text hook_question
        text source_ref
        text source_excerpt
        text key_terms "JSON"
        int paper_hits
        real weight
    }
    bites {
        text id PK
        text concept_id FK, UK
        text reel "JSON scenes"
        text text
        text key_terms "JSON"
        text check_question_id FK
        int flagged
    }
    questions {
        text id PK
        text course_id FK
        text concept_id FK
        text type "mcq, short, cloze, translate"
        text prompt
        text options "JSON"
        text answer
        text rubric "JSON"
        text explanation
        text origin "bite, exam, fix"
        int flagged
    }
    exams {
        text id PK
        text course_id FK
        text kind "quiz, midterm, final"
        text status "in_progress, submitted, abandoned"
        int duration_min
        text started_at
        real score
        int max_score
    }
    exam_items {
        text exam_id PK, FK
        text question_id PK, FK
        int position
        text draft_response
    }
    attempts {
        text id PK
        text user_id FK
        text question_id FK
        text exam_id FK
        text response
        real score
        int correct
        text feedback
        text misconception
    }
    teachbacks {
        text id PK
        text user_id FK
        text concept_id FK
        text explanation
        int score
        text missing "JSON"
    }
    concept_progress {
        text user_id PK, FK
        text concept_id PK, FK
        real mastery
        real ease
        real interval_days
        int reps
        int lapses
        text due_at
        text studied_at
    }
    memory_entries {
        text id PK
        text user_id FK
        text course_id FK
        text concept_id FK
        text kind "misconception, strength, preference"
        text text
        text resolved_at
    }
    jobs {
        text id PK
        text user_id FK
        text course_id FK
        text type
        text status
        real progress
        text message
        text error
    }
    usage_ledger {
        text id PK
        text user_id FK
        text kind "credits, build"
        int amount
        text reason
    }
    ai_usage {
        text id PK
        text user_id FK
        text job "map, bites, quiz, grade"
        text model "provider:model"
        text mode "hosted, byok"
        int input_tokens
        int output_tokens
    }
```
