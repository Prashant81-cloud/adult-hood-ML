# adultHOOD

adultHOOD is a senior citizen assistance platform built as an npm workspaces modular monolith with Next.js App Router, Express, Mongoose (hosted MongoDB), Socket.IO, Leaflet + OpenStreetMap, and a bilingual (English & Hindi) AI Voice Assistant.

## Architecture & Project Structure

```text
adultHOOD/
├── apps/
│   ├── web/                # Next.js App Router frontend (TypeScript, Tailwind CSS, shadcn/ui, Leaflet)
│   └── api/                # Express + TypeScript backend (Mongoose, JWT cookies, Socket.IO, Zod)
├── packages/
│   └── shared/             # @adulthood/shared (shared types, constants, Zod schemas)
├── docs/
│   └── API.md              # REST API and Socket.IO event reference
├── .env.example
├── package.json            # npm workspaces root scripts
└── package-lock.json
```

### Key Implemented Modules

1. **Authentication, Provisioning & RBAC:** Admin-only account provisioning (no public self-registration), one-time initial administrator bootstrap (`npm run db:seed-admin`), mandatory first-login/reset password change, JWT access + rotating refresh tokens in HTTP-only cookies, `bcryptjs` password hashing, Next.js 16 `proxy.ts` + server/client route protection for `senior`, `personnel`, `volunteer`, and `admin` portals, and administrative audit logging.
2. **Grievance Lifecycle:** Senior submission (`GRV-...`), tracking timeline, admin filtering/search & personnel assignment, personnel accept/reject & progress updates, and admin resolution/closure.
3. **AI Voice Assistant (Hindi & English):** Browser Web Speech API STT & TTS + text fallback, Devanagari/Hinglish/English detection, LLM provider abstraction (`gemini` / `openai`) with deterministic local demo fallback, explicit confirmation gate before registering grievances, and backend-controlled status queries.
4. **Emergency SOS & Real-Time Assistance:** Two-step confirmed SOS alert (`SOS-...`), browser GPS capture with denied-permission manual address fallback, Leaflet + OpenStreetMap visualization, and authenticated Socket.IO updates across senior, admin, and personnel rooms. *(Demo coordination workflow — does not dispatch real emergency services.)*
5. **Daily Wellness Monitoring:** Large-button 4-question senior check-in, check-in streak & history, reminder configuration, repeated missed check-in detection & non-emergency escalation alerts (`WEL-...`), and personnel follow-up workflow.
6. **Assistance Services, Volunteers & Confidential Reporting:** Senior assistance requests (`SRV-...`), volunteer profile/availability & admin approval gate (only approved volunteers receive assignments), and confidential abuse/fraud reporting (`RPT-...`) restricted from ordinary volunteers and unauthorized personnel.
7. **Admin Dashboard & In-App Notifications:** Live MongoDB operational metrics with date-range filtering (`all`, `today`, `7d`, `30d`, `custom`) and a persistent real-time Notification Center across all portals.
8. **Digital Senior Citizen Identity Management:** Non-guessable `AHID-...` digital ID cards with printable/downloadable layout, scannable QR verification linking to `/verify/[token]` (exposing minimal status only), token rotation/revocation, protected supporting document uploads, and administrator verification review with audit logs.
9. **Pension & Government Welfare Assistance:** Official Indian Central & Rajasthan welfare scheme directory (`nsap.dord.gov.in`, `ssp.rajasthan.gov.in`, `pmjay.gov.in`, `food.rajasthan.gov.in`, `pmay-urban.gov.in`), category/state/district discovery with consent-gated indicative eligibility guidance, application assistance workflow (`WLF-...`), protected supporting documents, and helper assignment across active personnel and approved volunteers.
10. **Healthcare, Medicine Assistance, Home Support & External Integrations:** Admin-approved/explicitly-verified healthcare provider directory with distance sorting, appointment/home-healthcare/medicine requests (`HCR-...` / `MED-...`), protected prescription uploads (excluding volunteers from pharmacist privileges), expanded home assistance services (`grocery_assistance`, `transportation_assistance`, `hospital_visits`) on the volunteer workflow, and an extensible integration adapter registry with encrypted credentials, retry policies, execution logs, and clearly labelled demo fallbacks.
11. **Data Privacy, Consent Management & Security Hardening:** Granular per-purpose consent tracking & withdrawal with optional legal-representative support, purpose-scoped consent enforcement, AES-256-GCM encryption at rest (`DATA_ENCRYPTION_KEY`) across sensitive identity profiles, uploaded documents/prescriptions, emergency locations, and confidential safety reports, sanitized logs/queries, production HSTS/HTTPS enforcement, DSAR data export, legal-hold deletion evaluation, and configurable retention policies.

## Prerequisites

- Node.js 20+ (verified on Node.js 26.10.0)
- npm 10+
- Hosted MongoDB URI (e.g., MongoDB Atlas; no local MongoDB required)

## Installation & Environment Setup

1. Install workspace dependencies from the repository root:

   ```bash
   npm install
   ```

2. Configure backend environment variables (`apps/api/.env`):

   ```bash
   cp apps/api/.env.example apps/api/.env
   ```

   Required variables in `apps/api/.env`:
   - `PORT` (e.g. `4000` on macOS where AirPlay ControlCenter uses `5000`)
   - `MONGODB_URI` (hosted MongoDB connection string; ensure your current IP is whitelisted in Atlas)
   - `FRONTEND_URL` (`http://localhost:3000`)
   - `JWT_SECRET` (at least 32 characters)

   Optional backend variables:
   - `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN` (`15m`), `JWT_REFRESH_EXPIRES_IN` (`7d`)
   - `LLM_PROVIDER` (`auto` | `gemini` | `openai` | `fallback`), `LLM_API_KEY`, `LLM_MODEL`
   - One-time bootstrap variables (only needed when running `npm run db:seed-admin` with no existing administrator): `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`

   Bootstrap the first administrator account (one-time manual setup):

   ```bash
   INITIAL_ADMIN_NAME="Platform Administrator" \
   INITIAL_ADMIN_EMAIL="admin@example.org" \
   INITIAL_ADMIN_PASSWORD="StrongTempPassword123" \
   npm run db:seed-admin
   ```

   Running `npm run db:seed-admin` again once an administrator already exists safely skips without duplicating or overwriting accounts.

3. Configure frontend environment variables (`apps/web/.env`):

   ```bash
   cp apps/web/.env.example apps/web/.env
   ```

   Ensure `NEXT_PUBLIC_API_URL` matches the backend `PORT` (e.g., `NEXT_PUBLIC_API_URL=http://localhost:4000`).

## Local Development & Verification Commands

Run all commands from the repository root:

| Command | Description |
| --- | --- |
| `npm run dev` | Build `@adulthood/shared` and start shared watch, Express API, and Next.js Web concurrently |
| `npm run build` | Build `@adulthood/shared`, `apps/api`, and `apps/web` |
| `npm run start:api` | Start the compiled backend server |
| `npm run db:seed-admin` | Bootstrap the initial administrator account if no administrator exists |
| `npm run typecheck` | Typecheck `packages/shared`, `apps/api`, and `apps/web` |
| `npm run lint` | Run ESLint across `apps/web` |
| `npm run test:unit` | Run offline unit tests (language detection, fallback assistant, tokens, sanitization, rate limit) |
| `npm test` | Run all unit, integration, API, and end-to-end workflow tests |

See [docs/API.md](docs/API.md) for the complete REST and Socket.IO API reference.

## Step-by-Step Demo Instructions

1. Bootstrap the initial administrator with `npm run db:seed-admin` (if none exists yet), then start the application: `npm run dev`.
2. Sign in at `http://localhost:3000/login` as the administrator and use **User & Access Management** in `/admin` to provision test accounts for **Senior**, **Support Personnel**, and **Volunteer** (each receives a temporary password and must complete `/change-password` on first login before accessing portal dashboards).
3. **Workflow 1 — Bilingual Grievance via AI Assistant:**
   - In `/senior`, select **हिन्दी** (or type `"मुझे पानी की समस्या की शिकायत करनी है"`), answer the location prompt (`"सेक्टर 18, ब्लॉक ए"`), review the confirmation summary, and click **Confirm & Submit Grievance**.
   - Note the `GRV-...` tracking ID, switch to `/admin` to assign Support Personnel, update progress in `/personnel`, and ask the assistant `"मेरी शिकायत की स्थिति बताओ"` in `/senior`.
4. **Workflow 2 — Emergency SOS & Real-Time Map:**
   - In `/senior`, click **Trigger Emergency SOS**, allow or deny location permission (enter a manual landmark if denied), and click **Confirm & Send SOS Alert**.
   - Watch the alert appear immediately in `/admin` with OpenStreetMap coordinates; assign Support Personnel and track live status transitions from `/personnel` back to `/senior`.
5. **Workflow 3 — Wellness, Volunteers, Services & Safety Reports:**
   - Complete the daily check-in in `/senior` and check **Wellness Monitoring** in `/admin` (including **Check Missed Check-Ins**).
   - Update profile/availability in `/volunteer`, approve the volunteer in `/admin`, assign a Senior service request, and verify that confidential abuse/fraud reports submitted from `/senior` are visible in `/admin` and completely restricted from `/volunteer`.
