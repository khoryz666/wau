/**
 * Database schema and migrations (see docs/diagrams/erd.drawio.svg).
 *
 * Intent: migrations are append-only SQL strings in code so the built server carries them and a
 * fresh database is always created the same way. Never edit a shipped migration; add a new one.
 * Foreign keys cascade on delete so deleting a user or course removes everything under it (FR-03).
 */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','semester','monthly')),
    plan_expires_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(user_id);

  CREATE TABLE api_keys (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL DEFAULT 'anthropic',
    ciphertext BLOB NOT NULL,
    iv BLOB NOT NULL,
    tag BLOB NOT NULL,
    last4 TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE courses (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('conceptual','language')),
    exam_date TEXT,
    big_problem TEXT,
    share_code TEXT UNIQUE,
    shared_from TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX courses_user ON courses(user_id);

  CREATE TABLE source_files (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('notes','past_paper')),
    filename TEXT NOT NULL,
    text TEXT NOT NULL,
    char_count INTEGER NOT NULL,
    page_count INTEGER,
    created_at TEXT NOT NULL
  );
  CREATE INDEX source_files_course ON source_files(course_id);

  CREATE TABLE modules (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL
  );
  CREATE INDEX modules_course ON modules(course_id);

  CREATE TABLE concepts (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    title TEXT NOT NULL,
    why_it_matters TEXT NOT NULL,
    hook_question TEXT NOT NULL,
    source_ref TEXT NOT NULL,
    source_excerpt TEXT NOT NULL,
    key_terms TEXT NOT NULL,
    paper_hits INTEGER NOT NULL,
    weight REAL NOT NULL
  );
  CREATE INDEX concepts_course ON concepts(course_id);

  CREATE TABLE questions (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('mcq','short','cloze','translate')),
    prompt TEXT NOT NULL,
    options TEXT NOT NULL,
    answer TEXT NOT NULL,
    rubric TEXT NOT NULL,
    explanation TEXT NOT NULL,
    origin TEXT NOT NULL CHECK (origin IN ('bite','exam','fix')),
    flagged INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX questions_concept ON questions(concept_id);

  CREATE TABLE bites (
    id TEXT PRIMARY KEY,
    concept_id TEXT NOT NULL UNIQUE REFERENCES concepts(id) ON DELETE CASCADE,
    reel TEXT NOT NULL,
    text TEXT NOT NULL,
    key_terms TEXT NOT NULL,
    check_question_id TEXT NOT NULL REFERENCES questions(id),
    flagged INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE exams (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('quiz','midterm','final')),
    status TEXT NOT NULL CHECK (status IN ('in_progress','submitted','abandoned')),
    duration_min INTEGER NOT NULL,
    started_at TEXT NOT NULL,
    submitted_at TEXT,
    score REAL,
    max_score INTEGER NOT NULL
  );
  CREATE INDEX exams_course ON exams(course_id);

  CREATE TABLE exam_items (
    exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    draft_response TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (exam_id, question_id)
  );

  CREATE TABLE attempts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    exam_id TEXT REFERENCES exams(id) ON DELETE CASCADE,
    response TEXT NOT NULL,
    score REAL NOT NULL,
    correct INTEGER NOT NULL,
    feedback TEXT NOT NULL,
    misconception TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX attempts_question ON attempts(question_id);
  CREATE INDEX attempts_exam ON attempts(exam_id);

  CREATE TABLE teachbacks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    explanation TEXT NOT NULL,
    score INTEGER NOT NULL,
    missing TEXT NOT NULL,
    feedback TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE concept_progress (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    mastery REAL NOT NULL,
    ease REAL NOT NULL,
    interval_days REAL NOT NULL,
    reps INTEGER NOT NULL,
    lapses INTEGER NOT NULL,
    due_at TEXT,
    studied_at TEXT,
    PRIMARY KEY (user_id, concept_id)
  );

  CREATE TABLE memory_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    concept_id TEXT REFERENCES concepts(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('misconception','strength','preference')),
    text TEXT NOT NULL,
    created_at TEXT NOT NULL,
    resolved_at TEXT
  );
  CREATE INDEX memory_course ON memory_entries(user_id, course_id);

  CREATE TABLE jobs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('queued','running','done','failed')),
    progress REAL NOT NULL DEFAULT 0,
    message TEXT NOT NULL DEFAULT '',
    error TEXT,
    created_at TEXT NOT NULL,
    finished_at TEXT
  );

  CREATE TABLE usage_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('credits','build')),
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX usage_user ON usage_ledger(user_id, created_at);
  `,
  `
  -- v2: provider-neutral AI. A saved key now records its provider, endpoint and model,
  -- and every AI call logs its token usage so cost per plan can be checked.
  ALTER TABLE api_keys ADD COLUMN base_url TEXT;
  ALTER TABLE api_keys ADD COLUMN model TEXT;

  CREATE TABLE ai_usage (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job TEXT NOT NULL,
    model TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('hosted','byok')),
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX ai_usage_user ON ai_usage(user_id, created_at);
  `,
  `
  -- v3: look up which exam a question belongs to, and index every foreign key. Without these,
  -- deleting a course or account scans whole tables once per deleted row and blocks everyone.
  CREATE INDEX exam_items_question ON exam_items(question_id);
  CREATE INDEX concepts_module ON concepts(module_id);
  CREATE INDEX questions_course ON questions(course_id);
  CREATE INDEX bites_check_question ON bites(check_question_id);
  CREATE INDEX attempts_user ON attempts(user_id);
  CREATE INDEX teachbacks_user ON teachbacks(user_id);
  CREATE INDEX teachbacks_concept ON teachbacks(concept_id);
  CREATE INDEX concept_progress_concept ON concept_progress(concept_id);
  CREATE INDEX memory_course_only ON memory_entries(course_id);
  CREATE INDEX memory_concept ON memory_entries(concept_id);
  CREATE INDEX jobs_user ON jobs(user_id);
  CREATE INDEX jobs_course ON jobs(course_id);
  `,
  `
  -- v4: the fix written for a wrong answer, as JSON { explanation, questionId }.
  ALTER TABLE attempts ADD COLUMN fix TEXT;
  `,
  `
  -- v5: 1 when hosted credits paid for a question, which includes having the hosted AI mark it.
  -- Older questions count as paid if their owner ever spent credits, so nobody loses marking.
  ALTER TABLE questions ADD COLUMN hosted INTEGER NOT NULL DEFAULT 0;
  UPDATE questions SET hosted = 1 WHERE course_id IN (
    SELECT c.id FROM courses c JOIN usage_ledger l ON l.user_id = c.user_id WHERE l.kind = 'credits'
  );
  `,
];
