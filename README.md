# Adaptive Exams — IRT Computerized Adaptive Testing (CAT) Platform

> **Created with AI / Vibe Coding** — An end-to-end, production-style Computerized Adaptive Testing (CAT) and SaaS assessment platform engineered through AI-assisted ("vibe coding") development, pairing psychometric rigor with modern full-stack web architecture.

A full-stack, bilingual (**English LTR** & **Arabic RTL**) **Computerized Adaptive Testing (CAT)** and **Online Assessment Platform** powered by **Item Response Theory (2PL / 3PL IRT)**, **Bayesian Ability Estimation (EAP)**, **Google Gemini AI**, **Academic Integrity Proctoring**, **Paymob SaaS Billing**, and **Multi-Role Workspaces** — built with **Laravel 13**, **PHP 8.3+**, **React 19**, **Inertia.js v3**, and **Tailwind CSS v4**.

---

## Tech Stack & Core Architecture

| Layer | Technologies Used |
| --- | --- |
| **Backend Framework** | **PHP ^8.3**, **Laravel Framework ^13.17**, **Inertia Laravel ^3.8**, **Laravel Socialite ^5.33** |
| **Frontend & UI** | **React ^19.3.1**, **Inertia React ^3.11.0**, **Tailwind CSS ^4.0.0** (`@tailwindcss/vite`), **Vite ^8.0.0**, **Lucide React ^1.85** |
| **Typography & Math** | **KaTeX 0.16.11** (LaTeX formula rendering), **Plus Jakarta Sans**, **Cairo** (Arabic RTL), **JetBrains Mono** |
| **Psychometrics Engine** | Custom **2PL / 3PL IRT Engine**, **Bayesian EAP Estimator**, **Fisher Information Item Selection**, **TIF Profiler** |
| **AI & Document Parsing** | **Google Gemini API** (`gemini-2.5-flash` configurable), pure-PHP **DOCX / PDF / CSV / JSON** text extractor (`ZipArchive` + `FlateDecode`) |
| **Payments & SaaS Billing** | **Paymob Gateway** (Unified Intention Checkout & Classic Accept Iframe, HMAC-verified webhooks, multi-currency conversion) |
| **Data Visualization** | Custom interactive **SVG** charts (zero chart-library bloat: ICC curves, $\theta \pm SE$ trajectories, TIF, diagnostic scatter, histograms, QR codes) |
| **Database & Runtime** | **SQLite** or **MySQL** (`61` migrations, database-backed sessions, cache & job queues) |
| **Testing & Quality** | **PHPUnit ^12.5.12** (`27` test files, `126` tests, `2,420` assertions), **Laravel Pint ^1.27** |

### Codebase Footprint

- **19 Controllers** (including versioned REST API v1 in `Api\StudioApiController`)
- **9 Domain Services** (`AdaptiveEngineService`, `AiQuestionGeneratorService`, `AuditLogger`, `DocumentTextExtractor`, `PaymobService`, `PlanEntitlementService`, `QuestionImportParserService`, `TotpService`, `WebhookDispatcherService`)
- **31 Eloquent Models** across **61 Schema Migrations**, backed by **31 Factories** and a rich psychometric `DatabaseSeeder`
- **26 Inertia/React Pages** and **47 Reusable React Components**
- **1,917 Synchronized EN/AR Translation Keys** with automatic **LTR / RTL** directionality and **Dark / Light Mode** across every screen

---

## Core Platform Capabilities & Technical Depth

### 1. Adaptive Testing & Psychometric Engine (`AdaptiveEngineService`)
- **2PL & 3PL Item Response Theory**: Models item **discrimination ($a$)**, **difficulty ($b$)**, and **pseudo-guessing ($c$)** parameters:
  $$P_i(\theta) = c_i + (1 - c_i)\frac{1}{1 + e^{-a_i(\theta - b_i)}}$$
  dynamically adapting every exam session to the candidate's latent ability.
- **Bayesian Expected A Posteriori (EAP)**: Re-estimates latent ability ($\theta \in [-3.5, +3.5]$ quadrature grid at $0.05$ step resolution with log-sum-exp numerical stability) and **Standard Error (SE)** after every graded response. Automatically terminates when precision reaches `target_se`, `max_questions` is reached, or the calibrated item pool is exhausted.
- **Exposure Control & Blueprint Balancing**:
  - Selection strategies via **Fisher Information** $I_i(\theta)$: `deterministic` (Max Fisher Information), `randomesque` ($K$-nearest top informative items), and `random`.
  - Per-exam **Content Blueprint** topic weights across sub-topics.
  - **Practice Mode** prioritizes previously missed items and weak topics with hints enabled.
- **Psychometric Calibration & TIF Analytics**:
  - Live interactive **Item Characteristic Curve (ICC)** SVG preview while authoring items.
  - Exam **Test Information Function (TIF)** charts revealing precision peaks and coverage gaps across the ability spectrum.
  - **Empirical vs. Expected $P(\theta)$**, **Point-Biserial ($r_{pb}$)** item-total correlations, **Distractor Analysis**, and automated calibration flags (`low_discrimination`, `high_exposure`, `miscalibrated`, `low_point_biserial`).

### 2. Eight Calibrated Question Types & Accessible Runner
Supports all **8 calibrated formats** (`Question::SUPPORTED_TYPES`):
1. **Multiple Choice (`mcq`)** & **True/False (`true_false`)** with optional per-attempt option shuffling.
2. **Multi-Select (`multi_select`)** supporting multiple keyed correct choices.
3. **Numeric (`numeric`)** with configurable tolerance window, physical unit display, and automatic Arabic/Persian numeral normalization (`٠-٩`, `٫`).
4. **Short Answer (`short_answer`)** with multi-accepted answers and case-sensitivity control.
5. **Ordering (`ordering`)** with deterministic seeded per-attempt shuffling and interactive touch/click reordering.
6. **Matching (`matching`)** with deterministically shuffled right-column choices.
7. **Essay / Open Response (`essay`)** with max points, rubric criteria, pass thresholds, sample answers, instructor manual grading queue, and AI grading suggestions.

**Candidate Runner & Accessibility Features (`Exam/Runner`)**:
- **KaTeX** inline & block LaTeX math rendering (`$...$` / `$$...$$`), syntax-highlighted code blocks (`CodeHighlighter`), question images, and speed-controlled audio clips (`0.75x`, `1x`, `1.25x`, `1.5x`).
- Built-in **Calculator**, persistent **Scratchpad**, **Font Scaling**, **High-Contrast Mode**, and keyboard shortcuts (`?`, `1-4`/`A-D`, `Alt+C`, `Alt+S`, `Alt+H`).
- Local draft persistence & offline pending-sync recovery.

### 3. Exam Access Control, Accommodations & Academic Proctoring
- **Visibility & Monetization**: `public`, `groups_only`, or `unlisted` exams; optional **Access PINs**; redeemable single/multi-use **Exam Vouchers** with pricing, CSV export, and `ExamEnrollment` tracking; scheduling windows (`starts_at`, `closes_at`); attempt caps; and deferred result reveal (`hide_results_until_close`).
- **Per-Student Accommodations**: Individual overrides for `time_multiplier`, `extra_minutes`, `extra_attempts`, and `custom_closes_at`.
- **Proctoring Telemetry**: Single-browser **session lock** (unlockable live by instructors/admins), fullscreen enforcement, tab-switch / window-blur / devtools-shortcut / copy-paste / context-menu violation logging, periodic webcam snapshot capture, IP/device environment drift detection, **Integrity Risk Score**, and **Rapid-Guess** flags.

### 4. Google Gemini AI Suite & Governance (`AiQuestionGeneratorService`)
- **Pure-PHP Document Ingestion (`DocumentTextExtractor`)**: Extracts clean text from `.txt`, `.md`, `.csv`, `.json`, `.docx` (via `ZipArchive` OpenXML parsing), and `.pdf` (raw & `FlateDecode` streams) with zero external binary dependencies.
- **Teacher AI Suite**:
  - Generate calibrated questions from prompts or uploaded lesson materials with a review/approval pipeline.
  - **Bilingual Exam Translator** (`en` $\leftrightarrow$ `ar`, duplicate or in-place).
  - **AI Psychometric Item Doctor** (diagnoses and improves weak items) & **AI Essay Grading Assistant**.
- **Student AI Suite**:
  - **AI Socratic Tutor** on missed items in Mistake Bank and Results Review.
  - **AI Post-Exam Study Summary** & **AI Personalized Study Roadmap** linked to `StudentStudyGoal` targets.
- **Admin AI Governance**: Global AI kill-switch, configurable Gemini model (`gemini-2.5-flash` default), subscription-tier & site-wide daily/monthly quotas, live AI health check, and full `AiUsageLog` telemetry.

### 5. SaaS Subscriptions, Paymob Billing & Multi-Role Workspaces
- **Dynamic Plan & Entitlement Matrix (`PlanEntitlementService`)**: Admin-editable `SubscriptionTier` and `SubscriptionFeature` matrix separating Free and Pro capabilities for Students and Teachers/Academies.
- **Paymob Checkout (`PaymobService`)**: Supports both **Unified Intention Checkout** and **Classic Accept Iframe** flows, automatic USD-to-local currency conversion, callback verification, HMAC-validated webhooks (`/webhooks/paymob`), and per-user `SubscriptionPayment` history.

| Workspace | Key Capabilities |
| --- | --- |
| **Student Hub (`/student`)** | Attempt history, interactive $\theta$ progress chart, targeted practice launcher, **Mistake Bank** with live drill evaluator & **SM-2 Spaced Repetition**, Goal Planner, and verifiable **Certificates** (custom SVG **QR codes** & printable reports). |
| **Teacher Studio (`/teacher`, `/studio`)** | Cross-exam KPIs, Exam Creator & Detail Studio, Question Bank & Approved Shared Bank, **Bulk Import/Export** (JSON backups, CSV, **Moodle XML**, **IMS QTI XML 1.2/2.1**), Printable Paper Exam Sheets (with answer keys), Cohort Groups & Co-Teachers, Grading Queue, Live Proctoring Console, **White-Label Branding**, **HMAC-SHA256 Webhooks**, and **Token-Scoped REST API v1**. |
| **Admin Console (`/admin`)** | User lifecycle & teacher approval queue, Role/Subrole management (`super_admin`, `content_moderator`, etc.), **Audit Log** + CSV export, Subscriptions & Feature Matrix manager, Moderation Center (Question Reports, Shared Bank Queue, Live Violations), Soft-Delete Recycle Bin, Broadcast Notifications, CMS Legal/FAQ editor, and Queue/Scheduler Health dashboard. |

---

## REST API v1 (`routes/api.php`)

Authenticated via per-teacher scoped Bearer API tokens (`AuthenticateTeacherApiToken` middleware):
- `GET /api/v1/studio/exams` (`exams:read`)
- `GET /api/v1/studio/exams/{exam}/results` (`results:read`)
- `GET /api/v1/studio/groups` (`groups:read`)
- `POST /api/v1/studio/exams/{exam}/vouchers` (`vouchers:write`)

---

## Scheduled Artisan Tasks (`routes/console.php`)

| Command | Schedule | Purpose |
| --- | --- | --- |
| `exams:finalize-expired` | Every 15 minutes | Auto-submits expired in-progress attempts while respecting `expires_at`, accommodations (`time_multiplier`, `extra_minutes`, `custom_closes_at`), and practice runs, and dispatches bilingual notifications. |
| `exams:send-deadline-reminders` | Hourly | Sends `48h`, `24h`, and `2h` bilingual in-app alerts and queued reminder emails to pending group members. |
| `system:prune-stale` | Weekly (`Sunday 03:00`) | Prunes stale system records for long-term database hygiene. |

---

## Local Installation & Setup

### Prerequisites
- **PHP >= 8.3** (with `pdo_sqlite`/`pdo_mysql`, `zip`, `mbstring`, `openssl`, `fileinfo`)
- **Composer**
- **Node.js & npm**

### Quick Start

```bash
# 1. Install PHP & JavaScript dependencies
composer install
npm install

# 2. Configure environment & application key
cp .env.example .env
php artisan key:generate

# 3. Link storage & migrate + seed realistic psychometric/demo data
php artisan storage:link
php artisan migrate --seed

# 4. Build frontend assets (or run Vite dev server)
npm run build
# npm run dev

# 5. Start the application server (or run `composer run dev` for server + queue + vite)
php artisan serve
```

> **Optional Integrations in `.env`**:
> - **Gemini AI**: Set `GEMINI_API_KEY` (and `GEMINI_MODEL=gemini-2.5-flash`) to enable live AI generation, translation, Item Doctor, essay grading suggestions, and Socratic tutoring.
> - **Socialite OAuth**: Set `GOOGLE_CLIENT_ID`, `FACEBOOK_CLIENT_ID`, and `X_CLIENT_ID` (with secrets) to enable OAuth login buttons.
> - **Paymob Billing**: Set `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY` (or `PAYMOB_API_KEY` + `PAYMOB_IFRAME_ID`), `PAYMOB_INTEGRATION_ID`, `PAYMOB_HMAC_SECRET`, `PAYMOB_CURRENCY`, and `PAYMOB_USD_RATE`.

---

## Demo Accounts (Seeded via `DatabaseSeeder`)

All seeded accounts use password **`password`**:

| Role | Email | Notes |
| --- | --- | --- |
| **Super Admin** | `admin@exams.test` | Full platform governance, audit log, subscriptions, moderation |
| **Content Moderator** | `moderator@exams.test` | Academic content & shared question bank moderation |
| **Instructor (Pro)** | `instructor@exams.test` | Calibrated exams, groups, co-teaching, vouchers, webhooks, API tokens |
| **Co-Teacher** | `coteacher@exams.test` | Collaborative authoring & exam review |
| **Student (Free)** | `student@exams.test` | Completed adaptive attempts, certificates, mistake bank |
| **Student (Pro)** | `prostudent@exams.test` | AI Socratic tutor, SM-2 spaced repetition, study goals & roadmaps |

---

## Authentication & Security Highlights
- **RFC 6238 SHA1 TOTP 2FA** (`TotpService`) with Base32 provisioning URIs (`otpauth://`) and recovery codes
- Mandatory first-login password change flow for instructor-provisioned student accounts
- Login history auditing (IP, user agent, status) & admin force-logout controls
- Role & ownership authorization enforcement across every Student, Teacher, Co-Teacher, and Admin action
- **HMAC-SHA256** signed outbound teacher webhooks and inbound Paymob webhook signature verification

---

## Testing & Code Formatting

```bash
# Run the full PHPUnit feature & unit test suite (126 tests, 2,420 assertions)
php artisan test --compact

# Format PHP files with Laravel Pint
vendor/bin/pint --format agent
```

---

## Built with AI (Vibe Coding)

This project was designed and built using **AI-assisted development ("vibe coding")** — demonstrating how modern AI coding workflows can architect, implement, test, and refine a full-featured psychometric assessment SaaS from database migrations and mathematical IRT engines to bilingual React/Inertia interfaces and automated test suites.

---

## License

This project is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).
