# Gradex — Complete Build Blueprint (A‑to‑Z)

> **Purpose of this file.** This is a single, self‑contained specification for building the
> **Gradex** platform from scratch. Hand this file to an AI coding agent (Claude Code, etc.)
> in an empty repository and say *"build this"*, and it should be able to recreate the entire
> product — architecture, data model, business logic, and UI — without any other context.
>
> It describes the platform **as it actually is today** (not an idealized earlier draft). Every
> number, table and algorithm below is authoritative: reproduce them exactly. Where a value is
> marked **⚠ VERIFY**, it is a known placeholder that depends on a proprietary client source
> (see §19) — implement the mechanism exactly as written and keep the number in one editable
> place so it can be corrected later.

---

## 0. How to read / rules for the building agent

1. Build incrementally in the milestone order of **§20**. Do not generate everything in one pass.
2. The **tech stack (§2) is fixed**. Do not substitute frameworks. Install missing libraries; never swap the architecture.
3. The **business engines (§8–§12) are the heart of the product.** Build them first, as pure, framework‑agnostic, unit‑tested TypeScript modules under `src/lib/`, decoupled from UI and the database. Get them green before wiring any screen.
4. The database is **Firestore via the Firebase Admin SDK only** (server‑side). There is **no client Firebase SDK and no Firebase Auth** — auth is custom (§5).
5. **Design quality is a hard requirement (§4).** A functional‑but‑ugly result is a failed build.
6. Users are **HR / compensation professionals**, not engineers. Speak their language (jobs, grades, bands, factors, families, companies). Hide complexity.
7. The product is bilingual in spirit: UI copy is frequently **Azerbaijani**, data and code are English. Support secondary (English) names on org units and Azerbaijani labels on taxonomies.
8. After each milestone, append a short note to `PROGRESS.md`.

---

## 1. What Gradex is

Gradex is a cloud platform for **job leveling / grading** plus **Total Rewards** (pay structures and
workforce pay analysis) and **organization design** (an interactive org chart). It is modeled on the
**Willis Towers Watson Global Grading System (WTW GGS 4.2)** methodology, which the client supplied and
authorized the team to apply.

The GGS process has three sequential steps; Gradex implements all three and then builds several modules
on top:

1. **Scoping** — size the *organization* → a **Company Grade** (16–25), the grade of the CEO / top job and the ceiling of the structure.
2. **Banding** — place each job into one of **9 bands** via a decision tree; bands pick the career path (IC vs Management) and a candidate grade window.
3. **Grading** — evaluate each job against **7 standard factors** (with band‑specific level definitions) → a **global grade 1–25**.

On top of the engine:

- **Grade structure grid** — the signature GGS visualization (grades × bands).
- **Total Rewards** — build salary scales per grade and compare real employee pay against them (compa‑ratio, quartile penetration, gender pay gap, cost‑to‑min/mid).
- **Organization chart** — an interactive, auto‑arranging org tree with edit mode (drag‑to‑reparent), search spotlight, and Excel/PDF import.
- **Job descriptions** — AI‑assisted JD authoring, analysis and translation.
- **Multi‑company** — one deployment hosts many companies ("orgs"); users switch between them or view "All companies".
- **RBAC** — custom roles with per‑module, per‑action permissions.
- **AI layer** — Groq LLM fills the GGS questionnaire and writes/analyzes JDs; the deterministic engine still computes the grade so results stay explainable.
- **Audit trail** — every mutation logs an activity record.

---

## 2. Technology stack (fixed, with versions)

| Layer | Choice |
|---|---|
| Framework | **Next.js 16** (App Router) + **React 19** + **TypeScript** (strict) |
| Styling | **Tailwind CSS v4** (`@tailwindcss/postcss`) + a custom shadcn‑style component library on Radix primitives |
| Animation | **Framer Motion 12** |
| Icons | **lucide-react** |
| Charts | **Recharts 3** |
| Database | **Firebase Firestore** via **firebase-admin 14** (Admin SDK, **server‑only**) |
| Auth | **Custom** — `jsonwebtoken` (JWT in an httpOnly cookie) + `bcryptjs` (password hashing). **No Firebase Auth.** |
| Data fetching (client) | **@tanstack/react-query 5** |
| Light global state | **zustand 5** (used for the optional demo store) |
| Forms & validation | **react-hook-form 7** + **@hookform/resolvers** + **zod 4** (Zod schemas are the single source of types) |
| AI | **groq-sdk** (default model `openai/gpt-oss-120b`, overridable via `GROQ_MODEL`) |
| Excel I/O | **exceljs** |
| Document parsing | **unpdf**, **pdfjs-dist**, **mammoth** (DOCX) |
| PDF export (client) | **html2pdf.js** |
| Markdown render | a small custom `markdown.tsx` |
| Theme | **next-themes** (light/dark, dark is first‑class) |
| Toasts | **sonner** |
| Utility | `clsx`, `tailwind-merge`, `class-variance-authority` |
| Deployment | **Vercel** (App Router, Node serverless runtime) |

Key constraints baked into the code:

- **Never import `firebase-admin/auth`.** It pulls in `jwks-rsa → jose` (ESM‑only) and breaks `require()` in Vercel's Node serverless runtime. Auth is JWT+bcrypt only.
- The Admin SDK is **lazily initialized** (nothing at module load) so a missing credential throws a clean error instead of crashing the function on import.
- Every API route that touches the DB declares `export const runtime = "nodejs";` and `export const dynamic = "force-dynamic";`.
- TS path alias: `@/* → ./src/*`.

---

## 3. Project structure & conventions

```
src/
  app/
    (app)/                 Authenticated app (sidebar shell)
      dashboard/ scoping/ families/ families/[familyId]/
      jobs/ jobs/new/ jobs/bulk/ jobs/[jobId]/ jobs/[jobId]/grade/
      structure/ organization/ analytics/ job-descriptions/
      settings/ (profile, organization, members, users, roles, companies)
      layout.tsx           → renders <AppFrame>
    (auth)/ login/ change-password/
    api/                   Route Handlers (see §7)
    layout.tsx             Root layout (providers, theme, fonts)
    page.tsx               Entry (redirects into the app / login)
  components/
    ui/                    Component library (button, card, dialog, select, tabs, …)
    app-shell/             app-frame, sidebar, topbar, company-switcher, global-search
    org/                   org-chart, unit-dialog
    analytics/ charts/ dashboard/ grading/ ai/ wizard/   feature components
    grade-badge, grade-explainer, scale-visual, jobs-table, structure-table, …
  contexts/                auth-context (client session)
  hooks/                   use-org-data, use-mutations, use-org-units, use-pay-structures
  lib/
    auth.ts                JWT sign/verify + cookie options (server-only)
    auth/permissions.ts    Permission model (shared client+server, no framework imports)
    firebase/admin.ts      Lazy Admin SDK init (server-only)
    firebase/client.ts     (optional web config; app runs without it)
    scoping/               Pure scoping engine + tests
    grading/               Pure grading engine, factors, band-factors, bands, banding-suggest, references + tests
    org/                   structure (taxonomy + tree), chart-layout (SVG layout), structure-file (import)
    pay/                   scale (salary table), analytics (workforce), employee-file (import)
    export/                excel, job-document, pay-analysis-document
    server/                org (company-scoped Admin helpers), ai (Groq), jd, parse
    demo/seed.ts           Optional in-browser demo seed
    grade-colors.ts        1–25 perceptual color ramp
    time.ts utils.ts
  types/
    index.ts               Zod schemas → TS types for all domain docs
    html2pdf.d.ts
middleware.ts              Cookie-presence gate (redirect to /login)
firestore.rules            Legacy defense-in-depth rules (Admin SDK bypasses them; see §5.4)
storage.rules
scripts/
  create-user.ts           Create an initial user (bcrypt hash)
  seed.ts                  Seed a Firestore demo org
  seed-org-structure.ts    Seed org units
  sim-layout.ts            Simulate/verify org-chart layout aspect & overlaps
```

**Conventions**

- All domain docs are defined as **Zod schemas** in `src/types/index.ts`; TS types are `z.infer<...>`. Runtime‑validate on write.
- Engines in `lib/scoping` and `lib/grading` are **pure** and unit‑tested with **vitest** (`*.test.ts` beside each module). They never import React or Firestore.
- Server‑only modules start with `import "server-only";`.
- API response envelope: `{ success: boolean, data?, error?, ... }`. Timestamps are stored and returned as **epoch millis (number)**, not Firestore `Timestamp` — a recursive `toMillis()` converts on read.

---

## 4. Design system (hard requirement)

Gradex must look like a premium modern SaaS (Linear / Vercel / Attio / Stripe Dashboard): restrained,
confident, data‑dense but never cluttered.

- **Brand:** name *Gradex*, geometric sans (Inter/Geist). Calm, precise, trustworthy.
- **Color:** everything as CSS variables / Tailwind v4 theme tokens so **light & dark both work** (dark is first‑class). Primary accent: a deep indigo‑violet (`#5B5BD6`–`#6E56CF`). True‑neutral gray scale (poles `#0A0A0B` / `#FAFAFA`). Semantic green/amber/red/blue.
- **Grade ramp:** the 25 grades map to a perceptually smooth ramp (low = cool/muted → high = warm/saturated), defined once in `grade-colors.ts` and used consistently in the grid, badges and charts, so a grade is recognizable by color anywhere.
- **Typography:** tabular figures (`font-variant-numeric: tabular-nums`) wherever grades/scores/money align in columns. Clear type scale.
- **Layout:** 8px spacing grid; 8px card / 6px input / 12px modal radii; 1px neutral borders over heavy shadows; soft shadows only for elevated surfaces. App shell = collapsible left sidebar + top bar (company switcher, global search, theme toggle, user menu) + content area with a consistent page header (title, description, primary action top‑right). Max content width on wide screens.
- **Motion (Framer Motion):** wizard step transitions (gentle slide+fade, 150–250ms ease‑out); subtle card stagger on mount; **animated count‑up** on computed numbers (grades, money). Tasteful and fast; respect `prefers-reduced-motion`.
- **Components to standardize once and reuse:** buttons (primary/secondary/ghost/destructive), inputs, selects, comboboxes (with `<datalist>`), multi‑step wizard shell + progress, sortable/filterable data table, stat cards, badges (grades/bands), tooltips, modals, toasts, **designed empty states**, **skeleton loaders**, the grade‑grid, charts.
- **Every** list/table/dashboard needs a designed empty state and skeleton loaders. No raw "Loading…" text, no blank flashes.
- **Accessibility:** WCAG AA contrast, full keyboard nav (arrow+enter to pick wizard levels), proper ARIA via Radix, focus management in wizard/modals.
- **Pastel org‑chart palette:** see §13 (soft pastel fills with luminance‑based auto‑contrast text).

---

## 5. Authentication & authorization

### 5.1 Auth model (custom, not Firebase Auth)

- Users live in the top‑level Firestore **`users`** collection with a bcrypt **`passwordHash`**.
- Login (`POST /api/auth/login`) takes `{ username, password }`, looks up `users where username == lower(username) and isActive == true`, verifies with `bcrypt.compare`, then issues a **JWT** (`jsonwebtoken`, 7‑day expiry) carrying `{ userId, username, role, displayName }`.
- The JWT is stored in an **httpOnly cookie `gradex_token`** (`secure` in production, `sameSite: lax`, `path: /`, `maxAge` 7d). `JWT_SECRET` from env (dev fallback string).
- On login the response also sets a **non‑httpOnly** cookie `gradex_company` to the user's first accessible company id (so the client can read the active company).
- `middleware.ts` is a lightweight **presence gate**: no `gradex_token` and not on `/login` → redirect to `/login`; has token and on `/login` → redirect to `/dashboard`. It does **not** verify the token (that happens server‑side in each route). It passes through `/_next/`, `/api/`, `/favicon`, `/icons/`, `/images/`.
- Endpoints: `auth/login`, `auth/logout` (clears cookies), `auth/me` (returns the current user from the token), `auth/change-password` (bcrypt re‑hash; clears `mustChangePassword`).
- `mustChangePassword` on the user forces a redirect to `/change-password` on first login.
- `src/lib/auth.ts` exports `AUTH_COOKIE`, `JWT_SECRET`, `signToken`, `verifyToken`, `COOKIE_OPTIONS`. `src/contexts/auth-context.tsx` holds the client session (fetched from `/api/auth/me`).

### 5.2 Permission model (`src/lib/auth/permissions.ts`, shared client+server)

- **Modules × actions.** `Action = "view" | "create" | "edit" | "delete"`. `PERMISSION_MODULES`:
  `dashboard (view)`, `jobs (v/c/e/d)`, `families` → labeled **"Departments"** (v/c/e/d), `scoping (v/e)`, `grading (v/c/e)`, `structure (view)`, `analytics` → "Analytics & pay" (v/c/e/d), `jd` → "Job descriptions" (v/c/e/d), `users (v/c/e/d)`, `roles (v/c/e/d)`, `companies (v/c/e/d)`.
- `PermissionMap = Record<module, Partial<Record<Action, boolean>>>`. Helpers: `emptyPermissions()`, `fullPermissions()`, `buildPermissions(spec)`.
- `can(ctx, module, action)` → admins (`ctx.isAdmin`) always pass; otherwise checks the map.
- **Built‑in role templates** (`DEFAULT_ROLES`, seeded on first use): **Administrator** (`isAdmin: true`, full), **HR Manager** (everything operational incl. analytics + jd, no user/role/company admin), **Analyst** (create/edit jobs, grading, jd; view the rest), **Viewer** (read‑only).

### 5.3 Server enforcement (`src/lib/server/org.ts`)

Every API route follows this pattern:

```
getActor(req)             // verify JWT from cookie → { userId, username, role, displayName } | null
getUserContext(userId)    // resolve role → { isAdmin, allCompanies, companyAccess[], permissions, roleId, roleName }
actorCan(req, module, action)   // convenience gate; admins bypass
getActiveOrgRef(req)      // concrete org DocumentReference the user may read/write
logActivity(orgRef, actor, {...})
```

- A user doc carries **`roleId`** → a `roles/{id}` doc with `{ name, isAdmin, permissions }`. Legacy `role: "admin"` / `isAdmin: true` still grant admin. Admin ⇒ `fullPermissions()` and all companies.
- **Backward‑compat:** users created before multi‑company (no `allCompanies`/`companyAccess`) are treated as full‑access so nobody is locked out.

### 5.4 Firestore rules (legacy / defense‑in‑depth)

`firestore.rules` exist (multi‑tenant membership + role gating under `orgs/{orgId}/**`) but **the app uses the Admin SDK, which bypasses rules**. Real enforcement is the server‑side permission model above. The committed rules are stale in places (they reference an older band set and a `members` subcollection + Firebase‑Auth `request.auth.uid`). Keep them as defense‑in‑depth, but **do not rely on them**; the source of truth for access is `src/lib/server/org.ts` + `src/lib/auth/permissions.ts`.

---

## 6. Multi‑company model

- Each company is a document in the top‑level **`orgs`** collection (see §7). "Org" and "company" are the same thing.
- A user's access lives on their `users` doc: **`allCompanies: boolean`** or **`companyAccess: string[]`** (org ids). Admins ⇒ all companies.
- The **active company** is carried in the non‑httpOnly cookie **`gradex_company`** (an org id, or the literal `"all"`). It is validated against the user's access on every request; unset/invalid falls back to the first accessible company.
- `GET /api/data` returns, for the active scope: `{ org, families, jobs, evaluations, activity }` plus `companies[]` (for the switcher) and `scope`. When scope = `"all"`, it aggregates across every accessible company (families/jobs tagged with `orgId`/`orgName`, evaluations gathered via a `collectionGroup("evaluations")` query filtered to the target orgs), and returns a synthetic `org = { id: "all", name: "All companies", scopeAll: true, companyCount }`.
- **Mutations require a single target company** — in "All companies" mode `getActiveOrgRef` returns null and the UI must ask the user to pick a company first.
- Client: `useOrgData()` and `useCompanyScope()` (React Query, `queryKey: ["org-data"]`, `staleTime: 15s`). `setActiveCompany(id)` writes the cookie and `invalidateQueries()`. The company switcher lives in the top bar.
- **Per‑company `companyGradeOverride` (16–25 | null):** a manual Company Grade that overrides the scoping‑derived one. Used when different verticals grade against their own ceiling (e.g. Payment=18, FinTech=18, BirMarket=17). Set via `PATCH /api/companies` (gated `scoping:edit`) and surfaced in *Settings → Organization*. Everywhere the Company Grade is needed, use `companyGradeOverride ?? scoping.result.companyGrade ?? fallback`.

---

## 7. Firestore data model & API surface

### 7.1 Collections

**Top‑level**

- **`users/{userId}`** — `{ username (lowercased), passwordHash (bcrypt), displayName, email?, role?, roleId?, isAdmin?, allCompanies?, companyAccess?[], isActive, mustChangePassword?, lastLoginAt?, createdAt }`.
- **`roles/{roleId}`** — `{ name, description, isSystem, isAdmin, permissions: PermissionMap, createdAt, updatedAt }`.
- **`orgs/{orgId}`** — the company. Fields = the `orgSchema` (below).

**Subcollections under each org**

- `orgs/{orgId}/families/{familyId}` — job families (a.k.a. "Departments" in the UI).
- `orgs/{orgId}/jobs/{jobId}` — jobs.
- `orgs/{orgId}/jobs/{jobId}/evaluations/{evalId}` — immutable grading history (one per grading run).
- `orgs/{orgId}/activity/{activityId}` — append‑only audit log `{ type, actorId, actorName, targetType?, targetId?, summary, metadata?, createdAt }`.
- `orgs/{orgId}/orgUnits/{unitId}` — organization chart nodes (see §13).
- `orgs/{orgId}/payStructures/{id}` — saved salary scales (see §14).
- `orgs/{orgId}/jds/{id}` — saved job descriptions (see §15).

### 7.2 Zod schemas (authoritative — `src/types/index.ts`)

```ts
roleSchema          = enum(["admin","analyst","viewer"])        // legacy role string
careerPathSchema    = enum(["IC","M"])
bandKeySchema       = enum(BAND_KEYS)                           // from grading/bands
jobStatusSchema     = enum(["draft","graded","needs_review"])
confidenceSchema    = enum(["high","medium","low"])

scopingInputsSchema = {
  revenueMillions: number≥0, currency=string("USD"),
  fteEmployees: int≥0,
  geographicBreadth: enum(["domestic","international","global"]),
  diversityComplexity: enum(["low","medium","high"]),
  industry?: string,
}
scopingResultSchema = {
  revenueGrade, fteGrade, dcGeoGrade, companyGrade, ceoGrade : int 16..25,
  topGrade, bottomGrade : int 1..25,
  usedGrades: int[],
  businessSize: enum(["small","medium","large"]),
}
orgSchema = {
  id, name, slug, logoURL?, industry, currency, createdBy, createdAt, updatedAt,
  scoping?: { inputs, result, completed, completedAt|null } | null,
  companyGradeOverride?: int 16..25 | null,     // §6
}
familySchema = { id, name, key, description="", color?, jobCount=0, createdAt, updatedAt }
factorSelectionsSchema = record(FACTOR_IDS → int|null)
evaluationSchema = {
  id, factorSelections: record<string,int>, factorScores: record<string,number>,
  rawScore, rMax, computedGrade, finalGrade:int 1..25,
  bandWindow:{lo:int,hi:int}, anomaly:bool, flags:string[], confidence, breakdown:any[],
  gradedBy, gradedByName?, gradedAt, note?,
}
jobSchema = {
  id, title, code?, familyId, section?, division?, unit?,
  careerPath, band, description="", jobPurpose?, jd?, source?,
  reportsToJobId?: string|null,
  reportsToName?: string|null,                  // free-text manager when not yet a job
  currentGrade: int 1..25 | null, currentEvaluationId: string|null,
  confidence: confidence|null, flags: string[]=[],
  status, createdBy, createdAt, updatedBy?, updatedAt,
}
memberSchema, activitySchema, AppUser … (as above)
```

### 7.3 API routes (all under `src/app/api/…`, `nodejs` runtime, `force-dynamic`)

| Route | Methods | Purpose / gate |
|---|---|---|
| `auth/login` | POST | username+password → JWT cookie + company cookie |
| `auth/logout` | POST | clear cookies |
| `auth/me` | GET | current user from token |
| `auth/change-password` | POST | bcrypt re‑hash; clears `mustChangePassword` |
| `data` | GET | active‑company (or "all") bundle: org, families, jobs, evaluations, activity + companies list (§6) |
| `companies` | GET/POST/PATCH | list/create companies; PATCH sets `companyGradeOverride` (`scoping:edit`) |
| `scoping` | GET/POST | read/compute+persist scoping on the active org (`scoping:edit`) |
| `families` , `families/[familyId]` | GET/POST/PATCH/DELETE | job families CRUD (`families:*`) |
| `jobs` , `jobs/[jobId]` | GET/POST/PATCH/DELETE | jobs CRUD (`jobs:*`); POST persists `reportsToName`/`reportsToJobId` |
| `jobs/[jobId]/evaluation` | POST | save a grading run → new `evaluation`, update job (`grading:create`) |
| `org-units`, `org-units/[id]`, `org-units/bulk` | GET/POST/PATCH/DELETE | org‑chart nodes; bulk import an edge list |
| `pay-structures`, `pay-structures/[id]` | GET/POST/PATCH/DELETE | saved salary scales (`analytics:*`) |
| `jds`, `jds/[id]` | GET/POST/PATCH/DELETE | saved job descriptions (`jd:*`) |
| `users`, `users/[id]` | GET/POST/PATCH/DELETE | user management (`users:*`) |
| `roles`, `roles/[id]` | GET/POST/PATCH/DELETE | role management (`roles:*`) |
| `members` | GET/POST | org membership |
| `parse` | POST | extract text from an uploaded PDF/DOCX (unpdf/pdfjs/mammoth) |
| `ai/jd` | POST | generate / rewrite / analyze / translate a JD (Groq) |
| `ai/grade` | POST | AI fills band + 7 factor levels from a JD → engine computes grade |
| `ai/bulk`, `ai/bulk-save` | POST | AI‑grade many jobs; persist results |
| `ai/explain` | POST | explain a chart/table in plain language (en/az) |
| `ai/compare-structures` | POST | compare two pay structures |
| `health` | GET | liveness |

Every mutating route: verify actor → check permission → resolve active org → write → `logActivity`.

---

## 8. GGS Step 1 — Scoping engine (`src/lib/scoping/engine.ts`)

Pure function `computeScoping(inputs): ScopingResult`. **Company Grade (16–25) = rounded average of three Scope Grades.**

**Revenue (millions USD) → scope grade** (lower threshold → grade; pick the highest tier the value meets):

| ≥ (M USD) | Grade |
|--:|:--|
| 100,000 | 25 |
| 50,000 | 24 |
| 10,000 | 23 |
| 5,000 | 22 |
| 2,000 | 21 |
| 1,000 | 20 |
| 500 | 19 |
| 150 | 18 |
| 75 | 17 |
| 0 | 16 |

**FTE employees → scope grade:**

| ≥ FTE | Grade |
|--:|:--|
| 200,000 | 25 |
| 75,000 | 24 |
| 27,500 | 23 |
| 10,600 | 22 |
| 4,100 | 21 |
| 1,600 | 20 |
| 620 | 19 |
| 240 | 18 |
| 90 | 17 |
| 0 | 16 |

**Diversity/Complexity × Geographic Breadth → scope grade:**

| D/C \ Geo | Domestic | International | Global |
|---|:--:|:--:|:--:|
| Low | 16 | 19 | 20 |
| Medium | 18 | 21 | 22 |
| High | 20 | 23 | 24 |

- `companyGrade = round((revenueGrade + fteGrade + dcGeoGrade) / 3)`; `ceoGrade = companyGrade`.
- `bottomGrade = 1`, `topGrade = companyGrade`, `usedGrades = [1 … companyGrade]`.
- **Business size:** ≤18 small · 19–22 medium · 23–25 large.
- `GEOGRAPHIC_BREADTH_OPTIONS` and `DIVERSITY_COMPLEXITY_OPTIONS` carry label+description for the wizard.
- Geographic breadth: *Domestic* = home country / small region; *International* = multi‑function across a region or several countries on different continents; *Global* = key functions on 3+ continents.

Unit tests must lock every tier boundary and the averaging/rounding.

---

## 9. GGS Step 2 — Banding (`src/lib/grading/bands.ts` + `banding-suggest.ts`)

**9 bands** (low → high). `BandKey = "1" | "2" | "3IC" | "4IC" | "3M" | "4M" | "5FS" | "5BS" | "ceo"`:

| Key | Code | Name | Path | Contributes through |
|---|---|---|---|---|
| `1` | 1 | Manual / Junior Admin | IC | Tasks |
| `2` | 2 | Clerical / Administrative | IC | Skills |
| `3IC` | 3IC | Professional | IC | Expertise |
| `4IC` | 4IC | Subject Matter Expert | IC | Deep expertise |
| `3M` | 3M | Junior Management / Supervisor | M | Leadership |
| `4M` | 4M | Middle Management | M | Leadership |
| `5FS` | 5FS | Senior Management | M | Functional strategy |
| `5BS` | 5BS | Top Management | M | Business strategy |
| `ceo` | CEO | CEO / Business Unit Manager | M | Business strategy (P&L) |

Each `BandDef` also carries a one‑sentence UI `description` (reproduce from the code).

**Banding decision tree** (`suggestBand(answers): { band, path, reasoning }`):

```
Managing people a focus?
├─ No  → Specific job functional knowledge?
│        ├─ No  → BAND 1
│        └─ Yes → Independence applying professional expertise?
│                 ├─ No  → BAND 2
│                 └─ Yes → Subject matter expert?
│                          ├─ No  → BAND 3IC
│                          └─ Yes → BAND 4IC
└─ Yes → Manage professionals and/or managers?
         ├─ No  → BAND 3M
         └─ Yes → Set/influence organizational FUNCTIONAL strategy?
                  ├─ No  → BAND 4M
                  └─ Yes → Set/influence BUSINESS strategy?
                           ├─ No  → BAND 5FS
                           └─ Yes → CEO / Business Unit Manager?
                                    ├─ Yes → CEO
                                    └─ No  → BAND 5BS
```

`BANDING_QUESTIONS` holds the ordered question titles + objectives for a guided UI. Each answer is a yes/no; the result includes human‑readable `reasoning`.

**Band grade windows.** Anchored to a **Company‑Grade‑20 reference map** (WTW GGS 4.2 User Guide p.18). Lower bands (1, 2, 3IC, 3M) are **size‑independent**; upper bands (4IC, 4M, 5FS, 5BS, CEO) **shift** with the Company Grade C by `C − 20`.

```ts
BASE_COMPANY_GRADE = 20
BASE_WINDOWS = {                 // ⚠ VERIFY against guide p.18 — see §19
  "1":{lo:6,hi:8}, "2":{lo:9,hi:11}, "3IC":{lo:12,hi:14}, "3M":{lo:13,hi:15},
  "4IC":{lo:15,hi:17}, "4M":{lo:15,hi:17}, "5FS":{lo:17,hi:18},
  "5BS":{lo:18,hi:19}, ceo:{lo:20,hi:20},
}
SHIFTING_BANDS = {4IC, 4M, 5FS, 5BS, ceo}

bandGradeWindow(band, C):
  shift = SHIFTING_BANDS.has(band) ? C - 20 : 0
  lo = clamp(base.lo + shift, 1, C); hi = clamp(base.hi + shift, 1, C); if lo>hi lo=hi
candidateWindow(band, scoped{lo,hi}, C) = bandGradeWindow ∩ scoped  (fallback to the band window if empty)
is5FSAvailable(C) = C >= 19   // 5FS is not offered for small BUs (CEO 16–18)
```

---

## 10. GGS Step 3 — The seven factors (`src/lib/grading/factors.ts` + `band-factors.ts`)

**Seven factors** (`FactorId`): `functionalKnowledge` (Job Functional Knowledge), `businessExpertise`,
`leadership`, `problemSolving`, `natureOfImpact`, `areaOfImpact`, `interpersonalSkills`. Each has a `name`,
a *"why it matters"* string, and an ordered list of levels. `DEFAULT_WEIGHTS` = all `1`.

- `factors.ts` holds a **universal** ladder per factor (used by the AI prompt catalog and as a fallback).
- `band-factors.ts` holds the **band‑specific** level sets — the authoritative grading input. `BAND_FACTOR_LEVELS: Partial<Record<BandKey, Record<FactorId, BandFactorLevel[]>>>`, where each level is `{ index, label, description, page }` (`page` = GGS 4.2 User Guide page). Defined for bands `1, 2, 3IC, 4IC, 3M, 4M, 5FS, 5BS`; **CEO has no factor levels** (anchored to the Company Grade). `factorLevels(band, factorId)` returns the set (or `[]`).
- Each band evaluates the seven factors against **its own** level set (typically 1–4 levels per factor), extracted verbatim from the guide (§4.2–4.9). A job is graded only against the levels defined for its band. **Reproduce the full `BAND_FACTOR_LEVELS` table exactly from the source code** — it is the single largest piece of proprietary‑derived data and the level labels/descriptions/pages must match. ⚠ Some factors currently have fewer levels than the guide defines (see §19 item 3).

GGS grading principles to enforce in copy and logic: grade the **job, not the person**; assume a fully
competent incumbent; avoid grading on impact‑of‑error; document rationale.

---

## 11. Scoring algorithm (`src/lib/grading/engine.ts`)

`gradeJob(input): GradingResult` where `input = { selections, band, careerPath, scopedRange{lo,hi}, companyGrade, weights? }`.

**CEO band:** anchored — `finalGrade = clamp(companyGrade, scoped.lo, scoped.hi)`, window `{lo:hi:finalGrade}`, confidence `high`, no factors.

**All other bands:**

1. For each factor, read its **band‑specific** levels; `maxIndex = levels.length − 1`, weight `w` (default 1). `rMax += maxIndex*w`. If the selection is missing/out‑of‑range → mark incomplete, score 0.
2. Otherwise `rawScore += levelIndex*w`. **Only factors with `maxIndex > 0` contribute to placement:** `weightedNorm += (levelIndex/maxIndex)*w`, `weightSum += w`. (Single‑level factors carry no positional info and are excluded.)
3. `bandWindow = candidateWindow(band, scopedRange, companyGrade)`.
4. `overall = weightSum>0 ? weightedNorm/weightSum : 0` (0..1).
5. `computedGrade = round(bandWindow.lo + overall*(bandWindow.hi − bandWindow.lo))`.
6. `finalGrade = clamp(computedGrade, scopedRange.lo, scopedRange.hi)`.

**Flags / anomalies / confidence:**

- `pathMismatch` = band's path ≠ job's careerPath → flag + anomaly.
- `5FS` selected while `!is5FSAvailable(companyGrade)` → flag + anomaly.
- **Consistency checks** (warn, don't block): IC career path with near‑max Leadership → "may belong on the Management path"; |FunctionalKnowledge − ProblemSolving| ≥ 3 → "verify both selections are coherent".
- **Confidence:** `low` if anomaly; `medium` if any consistency warning; else based on how centered `finalGrade` is in the window (centeredness ≥ 0.34 → `high`, else `medium`); zero‑span window → `high`.

**Explainability (required):** `GradingResult` returns a per‑factor `breakdown` (`{id,name,levelIndex,levelLabel,maxIndex,score,weight,weightedScore}`), `rawScore`, `rMax`, `computedGrade`, `finalGrade`, `bandWindow`, `anomaly`, `confidence`, `flags`, `complete`. The review screen must show all of it, and it is stored on the evaluation for audit.

> **Why this model.** WTW's exact per‑grade scoring weights are proprietary (delivered via WTW software, not in the guide). Gradex uses a transparent, documented **in‑band placement**: the normalized average of the chosen band‑specific factor levels maps across the band's grade window, then is reconciled to the org's scoped range.

Unit tests must cover: CEO anchoring; a mid‑band placement; incomplete handling; path‑mismatch anomaly; 5FS availability; the two consistency checks.

---

## 12. AI grading & JD layer (`src/lib/server/ai.ts`, Groq — server‑only)

The AI **fills the GGS questionnaire**; the deterministic engine (§11) still computes the grade, so output stays explainable.

- `generateJD(ctx)` — writes a Markdown JD with fixed sections (Job Purpose / Key Responsibilities / Required Knowledge & Experience / Skills & Competencies / Scope & Impact).
- `gradeFromJD(jd, title?)` → strict JSON `{ band, careerPath, factors:{<factorId>:levelIndex × 7}, reasoning }`. The prompt embeds a band catalog and a factor‑level catalog built from the data.
- `extractJob(documentText)` → `{ title, jobPurpose, family }`.
- `rewriteJD(currentJD, changeSummary)`, `analyzeJD(jd, title?)` (best‑practice gap analysis with a completeness score), `translateJD(jd, "az"|"en")` (preserves Markdown).
- `compareStructures(a, b)` — Total Rewards comparison of two pay scales.
- `explainData({title, kind:"chart"|"table", data, language:"en"|"az"})` and `payInsights(summary)` — analytics narratives.
- Config: `GROQ_API_KEY` (required to enable AI), `GROQ_MODEL` (default `openai/gpt-oss-120b`; keep it current — Groq decommissions older models). `chatText` (temp 0.3–0.5) and `chatJSON` (temp 0.2, `response_format: json_object`). Inputs sliced to ~6–12k chars.

---

## 13. Organization chart module (`src/lib/org/*`, `src/components/org/*`, `/organization`)

### 13.1 Taxonomy (`structure.ts`)

`OrgUnit = { id, name, nameEn?, type, parentId|null, functionalLinks?[], headcount?, vacancies?, level?, order?, createdAt?, updatedAt? }`. Solid‑line hierarchy via `parentId`; `functionalLinks` are dotted‑line cross relationships.

**Type groups** (`TypeGroup`): `corporate`, `governance`, `non_agile` (Structural), `agile`. `UNIT_TYPES` (key, label, Azerbaijani `labelAz`, group, **pastel color**):

- *Corporate:* parent_company `#F3B0AA`, subsidiary `#AACFEC`, company `#F3B0AA`.
- *Governance (mint `#A6DCC0`):* governance_body, committee, commission, expert_group; **leadership** (Board of Directors) `#F3B0AA`.
- *Structural:* department `#C8CFBE`, division/section/unit `#E6E9E0`, office `#DBC1A6`, process `#EEB58C`, branches `#C6D29A`.
- *Agile:* tribe/squad `#DEE9A0`, functional_area `#F4CBA0`, coe `#ECDCB4`, chapter/guild `#B4E1DB`.

Helpers: `readableText(hex)` returns `#1a1c2e` if luminance > 0.5 else `#ffffff` (auto‑contrast on filled boxes); `unitColor(type,name,nameEn)` = type color, except a plain "Deputy Chairman of the Board" (no extra chief role) is blue `#AACFEC`; `typeDef`, `typesByGroup`, `childTypeOf(parentType)` (sensible default child type), `buildTree(units)` (flat → sorted `OrgNode[]`, orphans become roots), `descendantIds(units, id)` (prevents cyclic re‑parenting). `GROUP_COLOR` is a validated categorical palette for group accents; `EXCEL_TYPE_MAP`/`excelTypeToKey` map imported English type strings → keys.

### 13.2 Layout engine (`chart-layout.ts`)

`computeLayout(roots, orientation, isOpen)` does **recursive bounding‑box packing**; for a node with more than `GRID_WRAP` (5) children it switches to **masonry (shortest‑lane) packing** to fill the canvas compactly instead of sprawling sideways. Lane count is orientation‑aware: horizontal `ceil(sqrt(n))`, portrait `max(1, round(sqrt(n)*0.7))`. Connectors are **orthogonal elbows** with rounded corners (`edgePath`, branching on `Edge.dir ?? (orientation==="horizontal"?"right":"down")`). `buildSvg` renders filled colored boxes with auto‑contrast text; the chart also exports SVG/HTML. (A verification script `scripts/sim-layout.ts` reports aspect ratio and overlap count; target a near‑square aspect, zero overlaps.)

### 13.3 Chart UX (`org-chart.tsx`)

- **Scroll‑wheel zoom** toward the cursor (`onWheel`), pan, fit‑to‑view.
- **Search → Enter** focuses the best match (exact > prefix > order), **spotlights** the found card + its related set (ancestors + subtree) **and the connecting lines**, and **dims** everything else (`opacity-25 saturate-50`). Escape / "Hamısını göstər" clears. Spotlight set is computed from `parents` + a node index.
- **Edit mode** (`editMode` prop; `dnd = canEdit && editMode`): drag a card onto another to **re‑parent** it (blocked onto its own descendants, highlighted valid=primary / blocked=destructive). Group/synthetic nodes are not draggable.
- Per‑type **legend**, filled pastel cards, orientation toggle.
- The same edit mode + drag‑to‑reparent and type badges (`${color}55` bg, `#1a1c2e` text) exist on the **table** view (`structure-table.tsx`), with a "Redaktə rejimi" toggle. `reparent` toasts "Struktur yeniləndi".

### 13.4 Import (`structure-file.ts`, `org-units/bulk`)

Import an **edge list** / hierarchy from Excel (exceljs): columns for name, English name, type (mapped via `excelTypeToKey`), parent, headcount, etc. Bulk‑create org units. (The client reference format came from an `eng.pdf` org chart; replicate its compact visual style.)

---

## 14. Total Rewards / pay module (`src/lib/pay/*`, `/analytics`)

### 14.1 Salary scale (`scale.ts`)

`computePayScale(params, gradesAsc): PayRow[]`. Five reference points per grade: **LD** (lower decile), **LQ** (lower quartile), **Median**, **UQ** (upper quartile), **UD** (upper decile).

- `params = { startMedian, startAnchor?: "ld"|"lq"|"median"|"uq"|"ud", verticalPct, horizontalPct, currency, rounding?=50 }`.
- `verticalPct` = grade‑to‑grade midpoint increase (e.g. 0.08 = +8%/grade). `horizontalPct` (`h`) = step between adjacent reference points.
- The start number is interpreted at `startAnchor` and converted to the lowest grade's median (`anchorToMedian`). For grade index `i`: `median = startMedianValue*(1+verticalPct)^i`; `lq = median/(1+h)`, `ld = median/(1+h)^2`, `uq = median*(1+h)`, `ud = median*(1+h)^2`. All rounded to `rounding`. `spreadPct = round((ud/ld − 1)*100)`.
- `placeSalary(salary, row): { compaRatio = salary/median, penetration = (salary−ld)/(ud−ld)*100, zone: below|Q1|Q2|Q3|Q4|above, status: underpaid|meets|overpaid }`.
- `formatMoney(v, currency)` via `Intl.NumberFormat`.
- Saved scales live in `orgs/{orgId}/payStructures`; managed via `pay-structures` routes and `use-pay-structures`.

### 14.2 Workforce analysis (`analytics.ts`) — runs client‑side (employee PII never leaves the browser)

- `assignEmployees(employees, jobs, rows)` matches each employee to a **graded** job by position title (exact, then fuzzy contains), reads the grade's pay row, and computes placement, `costToMin` (to LD when underpaid), `costToMid` (to Median), tenure (from start date), age (from birth date), normalized gender.
- `analyzeWorkforce(assigned, rows): PayAnalysis` → headcount/assigned/unassigned, total & avg & median salary, under/over/meets counts, budget‑to‑min / budget‑to‑mid, avg compa‑ratio, **gender pay gap** (mean & median, male vs female), and distributions by grade, band, gender, department (top 10), compa‑ratio buckets, quartile zones, tenure groups, age groups.
- `EmployeeInput` import (`employee-file.ts`) from Excel: badge, name, department, division, team, position, start/birth date, gender, grossSalary.
- UI: `analytics/workforce-tab.tsx` (pay vs structure, equity, cost), `analytics/pay-structure-tab.tsx` (build/edit scales), `analytics/charts.tsx`, `analytics/explain-with-ai.tsx` (calls `ai/explain`). Export via `export/pay-analysis-document.ts`.

---

## 15. Job descriptions module (`/job-descriptions`, `src/components/ai/jd-assistant.tsx`, `jds` routes)

- Create/edit JDs in Markdown; saved in `orgs/{orgId}/jds`.
- AI assist (via `ai/jd` → `src/lib/server/ai.ts` + `src/lib/server/jd.ts`): **generate** from a title/band/factors, **rewrite** to match updated factor selections, **analyze** against best practice (gap report + completeness score), **translate** (AZ⇄EN).
- Upload a PDF/DOCX → `parse` route extracts text → `extractJob` → prefill a job, or `gradeFromJD` → AI grade.
- Render Markdown with `components/markdown.tsx` + `jd-viewer.tsx`. Export a JD to a document (`export/job-document.ts`, PDF via `html2pdf.js`).

---

## 16. Grading wizard (`/jobs/[jobId]/grade`) — the centerpiece

A multi‑step wizard with a persistent progress indicator and a **live preview** side panel:

- **Step 0 — Job basics** (from `/jobs/new`): title, family, description, **reports‑to** (a combo `<input list>` + `<datalist>` of existing job titles — select an existing job → `reportsToJobId`, or type a free‑text manager → `reportsToName`). Skipped when re‑grading.
- **Step 1 — Career path & banding:** choose IC vs Management (two large described cards), answer the banding questions (§9) → proposed band with reasoning, override via a band picker; show the resulting **candidate window** (band ∩ scoped range).
- **Steps 2–8 — the seven factors:** one factor per step; show the factor name, its *why‑it‑matters*, and the **band‑specific** levels as selectable cards (labels start at **L1, L2, L3…**, i.e. 1‑based display of the 0‑based index). A live side panel updates the running grade estimate (animated count‑up), per‑factor contributions, and the band window. Keyboard‑navigable (arrow + enter). Autosave a draft so nothing is lost on refresh.
- **Step 9 — Review & confirm:** full explainability (§11) — each factor's chosen level + points, raw score, mapping, band window, **final grade** in a large color‑coded badge, confidence indicator, and any anomaly/consistency flags with plain‑language suggestions. Optional rationale note. "Save grade" → `POST /api/jobs/[jobId]/evaluation` (new immutable `evaluation`; update the job's `currentGrade`/`currentEvaluationId`/`confidence`/`flags`/`status`), log activity, toast, route to job detail.
- Uses the active company's `companyGradeOverride ?? scoping.result.companyGrade` as the Company Grade; the scoped range likewise respects the override.
- **AI shortcut:** from a JD, `ai/grade` pre‑fills band + all 7 levels, then the user reviews and the engine computes — never let the AI output the grade directly.

---

## 17. Grade structure grid (`/structure`) — signature visualization

- **Rows (Y):** the org's used grades, **high at top → low at bottom**, each labeled with the number and its ramp swatch.
- **Columns (X):** career paths / bands — IC bands on the left, Management on the right, sharing grade rows (toggle "by band" vs "by path" granularity).
- **Cells:** each job is a compact chip (color‑coded by grade, family accent), placed at its grade row and band column; multiple jobs stack/wrap. Hover → tooltip (title, family, band, grade, confidence); click → job detail. Filters (family, status, confidence, "only flagged"). Empty grades still render their row.
- Polished, aligned, responsive (horizontal scroll on small screens), clean legend. Export to CSV and a print‑friendly PDF.

---

## 18. Dashboards & analytics (`/dashboard`, `/analytics`, family/job views)

Recharts, theme‑aware, with empty/loading states:

- **Stat cards:** total jobs, % graded, families, average grade, count needing review/flagged.
- **Grade distribution** (color‑ramped histogram), **band distribution**, **IC vs M split** (donut), **family comparison** (avg grade / spread per family).
- **Recent activity feed** (from the activity log) and an **anomaly panel** (flagged jobs, one‑click to review).
- Total Rewards analytics (§14): compa‑ratio distribution, quartile penetration, gender pay gap, cost‑to‑min/mid, tenure & age breakdowns — each with an optional **"Explain with AI"** narrative.
- Animated count‑ups on headline numbers.

---

## 19. Known open items (⚠ depend on the client's proprietary source tables)

These are **mechanisms implemented correctly but with placeholder numbers** that require the client's exact WTW GGS 4.2 source. Keep each in one editable place; do **not** guess the numbers (guessing reproduces the exact "wrong grade" bugs the client reported):

1. **Band → grade windows** (`bands.ts BASE_WINDOWS`) must be verified against **User Guide page 18** (the Company‑Grade‑20 grade map). Client example: **3IC should be 8–12**, not 12–14. Everything derives from this single table.
2. **Band‑specific factor levels** (`band-factors.ts`) — some band/factor combinations currently extract **fewer levels than the guide defines** (symptom: a factor shows only levels 0–1 where evaluation expects a 1–3 range). Needs the guide **§4 factor level definition tables** to complete.
3. **Per‑vertical Company Grade mapping** — e.g. Payment=18, FinTech=18, BirMarket=17. The ceiling is settable **now** via `companyGradeOverride` (§6); the full WTW‑global ↔ Company‑Grade mapping per vertical needs the client's mapping table.

Already shipped and settled: manual **reports‑to** entry (`reportsToName`), and the per‑company **`companyGradeOverride`** (fixes "graded on 25 by default").

---

## 20. Build milestones (do in order)

1. **Setup** — Next.js 16 + TS strict + Tailwind v4 + component library; design tokens (color ramp, dark mode); app shell (sidebar, top bar, company switcher); `.gitignore`, `README`, `PROGRESS.md`. (`.env.example` listing the vars in §21.)
2. **Auth + RBAC** — custom JWT (`jsonwebtoken`+`bcryptjs`), `users`/`roles` collections, permission model, middleware gate, `auth/*` routes, `scripts/create-user.ts`.
3. **Admin SDK + multi‑company** — lazy `firebase/admin.ts`, `orgs` collection, `server/org.ts` (actor/context/active‑org helpers), `GET /api/data`, company switcher, "All companies" scope.
4. **Scoping engine + wizard** — pure `computeScoping` with full tests (§8); wizard UI; persist to the org; gate grading until complete; `companyGradeOverride` in Settings.
5. **Families & jobs CRUD** — families ("Departments") pages, jobs table (search/filter/sort), create job (with reports‑to combo).
6. **Grading engine** — pure `bands.ts` / `factors.ts` / `band-factors.ts` / `banding-suggest.ts` / `engine.ts` with full tests (§9–§11). Get green before any UI.
7. **Grading wizard** (§16) — draft autosave, evaluations, review/explainability, activity logging.
8. **Grade structure grid** (§17).
9. **Dashboards & analytics** (§18).
10. **Organization chart** (§13) — taxonomy, layout engine, chart + table edit mode, search spotlight, Excel/PDF import.
11. **Total Rewards** (§14) — pay scale builder, workforce analysis, employee import, exports.
12. **Job descriptions + AI layer** (§12, §15) — Groq service, JD assistant, parse route, AI grade/bulk/explain/compare.
13. **Users/roles/companies admin UIs**, members.
14. **Polish pass** — empty states, skeletons, motion, dark‑mode audit, accessibility, responsive, seed scripts, performance (memoize the grid, paginate tables, code‑split wizard/charts).
15. **Deploy** — Vercel; document env vars; smoke test.

Update `PROGRESS.md` after each milestone.

---

## 21. Environment, config & deployment

**Server‑only env vars:**

- `JWT_SECRET` — signing secret for the auth JWT.
- **Firebase Admin credentials**, either `FIREBASE_SERVICE_ACCOUNT_BASE64` (base64 of the full service‑account JSON) **or** the trio `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` (private key with literal `\n`, un‑escaped at runtime).
- `GROQ_API_KEY` (+ optional `GROQ_MODEL`) — enables the AI layer; the app degrades gracefully without it.

**Config files:** `next.config.ts`, `postcss.config.mjs` (`@tailwindcss/postcss`), `eslint.config.mjs`, `tsconfig.json` (strict, `@/*` alias, include `**/*.mts`), `vitest.config.ts` (+ `@vitejs/plugin-react`, jsdom, testing‑library). `firebase.json`/`.firebaserc` for rules deploy; `firestore.rules` + `storage.rules` as defense‑in‑depth.

**Scripts:** `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `seed` (`tsx scripts/seed.ts`). Verification/seed scripts live in `scripts/` as `.ts`/`.mts` run with `npx tsx`.

**Deploy (Vercel):** import the GitHub repo, add all env vars (paste `FIREBASE_PRIVATE_KEY` with literal `\n`), deploy. Everything is App‑Router / Node‑serverless compatible; no custom server. `.gitignore` excludes `.env*` and the proprietary `docs/ggs-user-guide.txt`.

**Definition of done:** a user can log in → pick/scope a company → add a family and a job → run the banding+grading wizard → see the job correctly placed in the structure grid and dashboards → build a pay scale and analyze a workforce file → see it all in both light and dark mode, persisted in Firestore across refresh. Scoping and grading engines have passing unit tests and explainable results.

---

## 22. Legal / IP note

Gradex is an **independent platform** implementing the WTW GGS 4.2 methodology that the client supplied and
authorized the team to apply (the three‑step scoping/banding/grading process, the 1–25 scale, the 9 bands,
the seven factor names, the dual career path, and the structure grid). The proprietary WTW User Guide text is
kept **locally only** (`docs/ggs-user-guide.txt`, gitignored — never published). The scoping tables, band
windows, band‑specific factor levels, and grade map encoded here are the parameters the client authorized;
treat §19 numbers as **to‑be‑verified against the client's source** and keep them editable. Do not present
Gradex as a WTW product.
```
