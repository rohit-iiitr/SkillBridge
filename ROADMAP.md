# SkillBridge: Build Roadmap

**Problem:** Students can't easily see the gap between what they know and what jobs ask for.
**Product:** Upload a resume and pick or paste jobs. SkillBridge shows which skills you're missing, gives you a learning plan to close the gap, recommends jobs that fit, and tracks your applications.

**Stack:** React · Node.js · Python (NLP) · PostgreSQL · Vector DB

---

## 1. How the system fits together

```
┌──────────────┐     REST/JSON      ┌────────────────────┐     HTTP (internal)    ┌─────────────────────────┐
│  React SPA   │ ─────────────────► │  Node.js API       │ ─────────────────────► │  Python NLP Service     │
│  (Vite + TS) │ ◄───────────────── │  (Express + TS)    │ ◄───────────────────── │  (FastAPI)              │
└──────────────┘                    │  auth, CRUD,       │                        │  parsing, extraction,   │
                                    │  orchestration,    │                        │  embeddings, matching,  │
                                    │  app tracking      │                        │  gap + roadmap engine   │
                                    └─────────┬──────────┘                        └───────────┬─────────────┘
                                              │                                               │
                                              ▼                                               ▼
                                    ┌────────────────────────────────────────────────────────────────┐
                                    │ PostgreSQL (users, resumes, jobs, skills, applications, ...)   │
                                    │ + Vector store (pgvector, or Qdrant): resume/job/skill vectors │
                                    └────────────────────────────────────────────────────────────────┘
                                              ▲
                                    ┌─────────┴─────────┐
                                    │ Redis (job queue, │
                                    │ cache, sessions)  │
                                    └───────────────────┘
```

**What each service is responsible for**

| Service | Owns | Does NOT own |
|---|---|---|
| **React** | UI, file upload, dashboards, roadmap view, Kanban tracker | Business rules |
| **Node.js** | Auth (JWT), users, application tracking, job CRUD, request validation, calling the NLP service, rate limiting | Any ML/NLP logic |
| **Python** | Text extraction, skill extraction and normalization, embeddings, match scoring, gap analysis, roadmap generation | User auth, sessions |
| **PostgreSQL** | All relational data (the source of truth) | — |
| **Vector store** | Embeddings for semantic search ("jobs similar to my resume", "skills related to X") | Source-of-truth data |

**Vector DB decision:** start with **pgvector**, a PostgreSQL extension. That gives you one database, transactional consistency and simpler ops. Put all vector access behind a single `VectorStore` interface in Python, so you can switch to **Qdrant** later if scale or a dedicated vector DB matters (for example, to show it on a resume).

---

## 2. The core concept: skills as a normalized taxonomy

Everything depends on this. "ReactJS", "React.js" and "react" must all resolve to **one skill ID**. If they don't, gap detection gives wrong answers.

- **Seed taxonomy:** import an open skills dataset (ESCO skills, O*NET technology skills, or the Lightcast Open Skills list), then add your own tech-focused entries.
- **`skills` table:** `id`, `canonical_name`, `category` (language, framework, tool, soft skill, concept), `aliases[]`, `embedding`.
- **`skill_relations` table:** `prerequisite_of`, `related_to`, `parent_of` (for example, JavaScript → React → Next.js). This graph drives the learning roadmap.
- **Normalization pipeline:** exact alias match → fuzzy match (rapidfuzz) → embedding nearest-neighbour above a threshold → otherwise mark as an "unmapped" candidate for admin review.

---

## 3. Feature-by-feature design

### 3.1 Resume parsing
1. Upload a PDF or DOCX. Node stores the file in local disk or S3-compatible storage and creates a `resumes` row with `status=pending`.
2. Node calls Python: `POST /parse/resume {resume_id, file_url}`. Python runs the work in the background and writes progress to the `status` column.
3. **Text extraction:** `pdfplumber` / `PyMuPDF` for PDF, `python-docx` for DOCX. Add OCR fallback (`pytesseract`) later for scanned PDFs.
4. **Section segmentation:** a rule-based header detector (Education, Experience, Projects, Skills, Certifications).
5. **Entity extraction (spaCy):**
   - Contact info: regex for email, phone, LinkedIn and GitHub.
   - Education: degree, institution, dates.
   - Experience: title, company, duration, giving total years of experience.
   - **Skills:** spaCy `PhraseMatcher` / `EntityRuler` built from the taxonomy aliases, plus a fine-tuned NER model later.
6. **Skill evidence and proficiency estimate:** a skill listed only in the "Skills" section gets a low confidence score. A skill used in a project or a job gets a higher one, increased further by recency and duration.
7. Save the structured JSON plus a `user_skills` row for each skill (`skill_id`, `confidence`, `source`, `evidence_text`). Embed the full resume text and store the vector.
8. **The user confirms or edits the extracted skills in the UI.** This matters for accuracy, and it creates labeled data you can train on later.

### 3.2 Job description analysis
1. Jobs come from three sources: pasted by the user, created by an admin, or imported from a seed dataset (for example, the Kaggle LinkedIn job postings dataset, or a public API such as Adzuna or USAJobs; check each source's terms).
2. Extract: title, seniority, years required, location or remote, and **skills split into `required` and `preferred`**. Classify which a skill belongs to from sentence context ("must have", "nice to have", "bonus", "preferred").
3. Give each skill a weight. Required skills weigh more than preferred ones, and skills mentioned repeatedly or in the title weigh more again.
4. Save the result to `job_skills` (`job_id`, `skill_id`, `importance`, `weight`). Embed the job description and store the vector.

### 3.3 Skill gap detection
For a given (user, job) pair:
```
for each job_skill:
    if user has same skill_id            → MATCHED (scale by user confidence)
    elif user has a related skill with
         embedding similarity ≥ 0.75      → PARTIAL (transferable, e.g. Vue → React)
    else                                  → MISSING
gap_score   = Σ weight(missing) + 0.5·Σ weight(partial)
coverage    = 1 − gap_score / Σ weight(all)
```
**Output:** matched, partial and missing skills, each tagged required or preferred, plus a coverage percentage. Show it as a radar chart or chips in the UI.

### 3.4 Personalized learning roadmap
1. Input: the missing and partial skills from one job, or combined across the user's saved jobs.
2. **Expand prerequisites** using `skill_relations`. Don't recommend "Kubernetes" before "Docker" if the user lacks Docker.
3. **Topological sort** the subgraph, then order by `importance × number of target jobs needing it`.
4. Attach resources from a curated `learning_resources` table (title, URL, type, free or paid, estimated hours, difficulty).
5. Group into weekly milestones based on the user's stated hours per week.
6. Track progress: the user marks steps done, and finished steps add the skill to their profile with `source=roadmap`.
7. *Optional enhancement:* use an LLM to write a personalized explanation or suggest a project for each milestone. Keep the structure deterministic and use the LLM only for the wording.

### 3.5 Job matching and recommendations
A hybrid score, so results are explainable rather than a black box:
```
match_score = 0.50 · skill_coverage          (from 3.3)
            + 0.30 · semantic_similarity      (resume vector ↔ job vector, cosine)
            + 0.10 · experience_fit           (years, seniority)
            + 0.10 · preference_fit           (location, remote, role type)
```
- **Candidate retrieval:** vector ANN search returns the top 200 jobs, then each is re-scored with the full formula. This keeps it fast as the job count grows.
- Show *why* each job was recommended ("You match 8/10 required skills; missing: Docker, AWS").
- Later: use feedback signals (saved, applied, dismissed) to tune the weights.

### 3.6 Application tracking
- Kanban board: **Saved → Applied → OA/Assessment → Interview → Offer / Rejected**.
- Each application has a job link, applied date, notes, contacts, next follow-up date and status history.
- Dashboard: number applied this week, response rate, average match score of applications vs. outcomes.
- Reminders: follow-up nudges, as in-app notifications first and email later.

---

## 4. Data model (PostgreSQL)

```
users(id, email, password_hash, name, role, created_at)
profiles(user_id, target_roles[], location, remote_pref, hours_per_week, experience_years)

resumes(id, user_id, file_url, raw_text, parsed_json, status, is_primary, embedding vector(384), created_at)

skills(id, canonical_name, category, aliases text[], embedding vector(384))
skill_relations(from_skill_id, to_skill_id, relation_type)   -- prerequisite | related | parent

user_skills(user_id, skill_id, confidence, source, evidence_text, verified bool)

companies(id, name, website)
jobs(id, company_id, title, description, seniority, min_years, location, remote,
     source, source_url, posted_at, embedding vector(384), created_by)
job_skills(job_id, skill_id, importance, weight)             -- importance: required | preferred

skill_gap_reports(id, user_id, job_id, coverage, result_json, created_at)

learning_resources(id, skill_id, title, url, type, cost, est_hours, difficulty)
roadmaps(id, user_id, title, target_job_ids[], created_at)
roadmap_steps(id, roadmap_id, skill_id, order_idx, week, status, resource_ids[])

applications(id, user_id, job_id, status, applied_at, next_follow_up, notes)
application_events(id, application_id, from_status, to_status, at, note)

recommendation_feedback(user_id, job_id, action, at)          -- viewed | saved | dismissed | applied
```
Indexes: HNSW on every `embedding` column, GIN on `skills.aliases`, B-tree on foreign keys and `applications(user_id, status)`.

Migrations: use **Prisma** or **Knex** on the Node side as the single owner of the schema. Python reads and writes through SQLAlchemy models that mirror it, and never runs migrations.

---

## 5. API surface (first draft)

**Node.js (public, `/api/v1`)**
```
POST   /auth/register | /auth/login | /auth/refresh
GET    /me            PATCH /me/profile

POST   /resumes                 (multipart upload)
GET    /resumes/:id             (status + parsed result)
PATCH  /resumes/:id/skills      (user confirms/edits skills)

GET    /jobs?query=&skills=&remote=     POST /jobs (paste JD)     GET /jobs/:id
GET    /jobs/recommended
GET    /jobs/:id/gap            (skill gap vs current user)

POST   /roadmaps                {job_ids[]}     GET /roadmaps/:id
PATCH  /roadmaps/:id/steps/:stepId          {status}

GET    /applications            POST /applications     PATCH /applications/:id
GET    /dashboard/stats
GET    /skills/search?q=        (autocomplete)
```

**Python (internal only, not exposed publicly; authenticated with a shared service token)**
```
POST /parse/resume      POST /parse/job
POST /embed             POST /skills/normalize
POST /match/gap         POST /match/recommend
POST /roadmap/generate
GET  /health
```

---

## 6. Repository layout (monorepo)

```
SkillBridge/
├── apps/
│   ├── web/                 # React (Vite, TypeScript, Tailwind, React Query, React Router)
│   ├── api/                 # Node.js (Express, TypeScript, Prisma, Zod, JWT)
│   └── nlp/                 # Python (FastAPI, spaCy, sentence-transformers, SQLAlchemy)
│       ├── app/
│       │   ├── parsing/     # pdf/docx extraction, section segmentation
│       │   ├── extraction/  # skills, education, experience
│       │   ├── taxonomy/    # normalization, skill graph
│       │   ├── matching/    # gap, scoring, recommendations
│       │   ├── roadmap/
│       │   └── vectorstore/ # pgvector impl (+ qdrant impl later)
│       └── tests/
├── data/
│   ├── taxonomy/            # seed skill lists, aliases, relations
│   ├── jobs_seed/           # sample job postings
│   └── eval/                # hand-labeled resumes/JDs for accuracy testing
├── infra/
│   └── docker-compose.yml   # postgres+pgvector, redis, api, nlp, web
├── docs/
└── ROADMAP.md
```

---

## 7. Phased delivery plan

Rough timeline for one developer working part-time (about 15–20 h/week). Each phase ends with something you can demo.

### Phase 0: Foundations (Week 1)
- [ ] Monorepo, git, ESLint/Prettier, Ruff/Black, pre-commit hooks
- [ ] `docker-compose`: Postgres with pgvector, Redis
- [ ] Skeleton apps: React "hello", Node `/health`, FastAPI `/health`, with Node → Python call wired up
- [ ] Prisma schema v1 and first migration
- [ ] CI (GitHub Actions): lint and tests for all three apps
- **Demo:** `docker compose up` starts the whole stack.

### Phase 1: Auth and skeleton UI (Week 2)
- [ ] Register, login and refresh with JWT (httpOnly cookie), bcrypt, Zod validation
- [ ] React: routing, auth pages, protected layout, API client with React Query
- [ ] Profile page (target roles, hours per week, location preferences)
- **Demo:** sign up, log in and edit your profile.

### Phase 2: Skill taxonomy and resume parsing (Weeks 3–5) ← *the core NLP work*
- [ ] Import the seed taxonomy (about 2–5k skills, with aliases) and a script to embed every skill
- [ ] Skill normalization service (alias, then fuzzy, then embedding)
- [ ] PDF/DOCX text extraction and section segmentation
- [ ] spaCy EntityRuler skill extraction and regex contact extraction
- [ ] Experience and education extraction (rules first)
- [ ] Async processing with a status column; the frontend polls or uses SSE
- [ ] UI: upload → "parsing…" → editable skill chips with confidence
- [ ] **Evaluation set:** hand-label 30–50 resumes and measure skill-extraction precision and recall
- **Demo:** upload a resume and see a structured profile you can correct.

### Phase 3: Job analysis and skill gap (Weeks 6–7)
- [ ] Import the job seed dataset and a JD parsing pipeline (required vs preferred, weights)
- [ ] Paste a custom JD → parsed job
- [ ] Gap algorithm (matched / partial / missing) and its endpoint
- [ ] UI: job detail page with coverage %, color-coded skill chips and a radar chart
- [ ] Unit tests for scoring edge cases
- **Demo:** choose a job and see exactly which skills you're missing.

### Phase 4: Matching and recommendations (Weeks 8–9)
- [ ] Resume and job embeddings stored, with an HNSW index
- [ ] Hybrid scoring: ANN retrieval, then re-ranking
- [ ] "Recommended for you" feed with an explanation on each card
- [ ] Job search with filters (skills, remote, seniority)
- [ ] Record feedback (save, dismiss)
- **Demo:** a ranked job feed that explains each match.

### Phase 5: Learning roadmap (Weeks 10–11)
- [ ] Seed `skill_relations` (prerequisites) for the top ~300 tech skills
- [ ] Curate `learning_resources` (2–3 free resources per top skill)
- [ ] Roadmap engine: prerequisite expansion, topological sort, weekly plan
- [ ] UI: timeline or step view, mark steps done, progress bar; finishing a step updates your skills
- [ ] *(Optional)* LLM-written explanations and project ideas per milestone
- **Demo:** "Close the gap for these 3 jobs" produces a week-by-week plan.

### Phase 6: Application tracking and dashboard (Week 12)
- [ ] Applications CRUD and status history
- [ ] Kanban board with drag and drop (`dnd-kit`)
- [ ] Dashboard: pipeline counts, weekly activity, response rate, follow-ups due
- [ ] "Track this job" button on job and recommendation cards
- **Demo:** the full journey, from resume to gap to roadmap to apply to track.

### Phase 7: Hardening and deployment (Weeks 13–14)
- [ ] Security: rate limiting, file-type and size checks, malware-safe parsing, Helmet, CORS, secrets in env vars
- [ ] Privacy: resumes contain personal data, so add encryption at rest for files, a "delete my data" endpoint and minimal logging of resume text
- [ ] Observability: structured logs (pino / structlog), request IDs across services, error tracking (Sentry)
- [ ] Tests: API integration tests (Supertest), NLP regression tests against the eval set, and E2E tests for key flows (Playwright)
- [ ] Deploy: web to Vercel or Netlify; API and NLP as containers on Render, Railway, Fly or AWS; managed Postgres with pgvector (Neon, Supabase or RDS)
- **Demo:** a public URL, with a README that includes an architecture diagram and screenshots.

### Phase 8: Stretch goals (later)
- Fine-tune a NER model on the corrected skill labels collected in Phase 2
- Use a cross-encoder to re-rank job matches
- Move to Qdrant behind the `VectorStore` interface and benchmark it against pgvector
- Resume improvement suggestions ("add metrics to this bullet", "missing keywords for this job")
- Browser extension that captures job postings from career sites into the tracker
- Recruiter or admin side: post jobs and find matching candidates
- Learning-to-rank trained on recommendation feedback

---

## 8. Key NLP and ML choices

| Task | MVP approach | Upgrade path |
|---|---|---|
| Text extraction | pdfplumber, python-docx | OCR (Tesseract) for scanned PDFs |
| Section detection | Header regex and heuristics | Line classifier (logistic regression on layout features) |
| Skill extraction | spaCy EntityRuler from taxonomy aliases | Fine-tuned spaCy or transformer NER on collected labels |
| Normalization | Alias → rapidfuzz → embedding NN | Active learning queue for unmapped terms |
| Required vs preferred | Keyword cues per sentence | Small sentence classifier |
| Embeddings | `sentence-transformers/all-MiniLM-L6-v2` (384-d, fast, runs on CPU) | `bge-base` / `e5-base` (768-d) if quality needs a boost |
| Matching | Weighted hybrid score | Cross-encoder re-rank; learning-to-rank on feedback |
| Roadmap | Skill graph and topological sort | LLM-assisted explanations and project ideas |

**Measure, don't guess.** Keep `data/eval/` and track skill-extraction precision and recall, plus recommendation quality (precision@10 on a few hand-judged profiles), every time the pipeline changes.

---

## 9. Concepts to learn along the way

- **React:** component design, React Query (server state), forms (React Hook Form + Zod), charts (Recharts), drag and drop
- **Node.js:** layered architecture (routes → controllers → services → repositories), JWT auth, file uploads (multer), validation, error middleware
- **Python and NLP:** tokenization, NER, spaCy pipelines, rule-based vs statistical extraction, embeddings, cosine similarity, evaluation metrics
- **PostgreSQL:** normalization, indexing, JSONB, migrations, query plans (`EXPLAIN ANALYZE`)
- **Vector DBs:** embeddings, ANN indexes (HNSW), hybrid search, choosing a similarity threshold
- **System design:** service boundaries, async jobs, idempotency, sharing a schema across services
- **DevOps:** Docker, Compose, CI/CD, environment config, deployment

---

## 10. Risks and how to handle them

| Risk | Mitigation |
|---|---|
| Resume layouts vary a lot, so parsing breaks | Let users edit everything after parsing; collect corrections; test against a diverse eval set |
| Skill taxonomy gets messy or has duplicates | One canonical ID per skill, an alias table and an admin review queue for unmapped terms |
| No real job data | Start with a public dataset and user-pasted JDs; respect site terms and don't scrape sites that forbid it |
| Scope creep | Ship the phases in order; Phases 2–3 are the MVP core, everything else builds on them |
| Embedding model is slow on CPU | Use a small model, embed in batches, cache vectors, and only re-embed when the text changes |
| Personal data in resumes | Encryption, access control, a data deletion endpoint, no resume text in logs |

---

## 11. Definition of MVP

A student can **sign up → upload a resume → confirm their skills → paste or pick a job → see the skill gap → get a learning roadmap → see recommended jobs → track applications.**
That's Phases 0–6. Everything after that improves quality or reach.
