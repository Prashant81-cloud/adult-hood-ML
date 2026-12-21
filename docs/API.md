# adultHOOD API Documentation

Base URL (local default): `http://localhost:4000` (or `http://localhost:5000` if `PORT=5000`).

All protected endpoints use HTTP-only cookies (`adulthood_access_token` and `adulthood_refresh_token`) and JSON responses shaped as:

- Success: `{ "success": true, "message?": string, "data": T }`
- Error: `{ "success": false, "message": string, "code?": string, "errors?": Record<string, string[]> }`

---

## Health

- `GET /health` — Public API health check (`{ status: "ok", message: "adultHOOD API is running" }`).

## Authentication & RBAC (`/api/auth`, `/api/portals`)

- `POST /api/auth/login` — Authenticate with `email` and `password`, sets HTTP-only JWT cookies.
- `POST /api/auth/refresh` — Rotate refresh token and issue fresh access + refresh HTTP-only cookies.
- `POST /api/auth/logout` — Revoke stored refresh token hash and clear cookies.
- `GET /api/auth/me` *(authenticated; allowed while `mustChangePassword` is pending)* — Return current user profile including `mustChangePassword`.
- `POST /api/auth/change-password` *(authenticated; allowed while `mustChangePassword` is pending)* — Verify `currentPassword`, set `newPassword`, clear `mustChangePassword`, rotate session cookies, and record `password_changed` audit log.
- `GET /api/portals/:role` *(authenticated + password changed + matching role)* — Verify role-based portal authorization (`senior`, `personnel`, `volunteer`, `admin`).

## Grievances (`/api/grievances`)

- `POST /api/grievances` *(senior)* — Create grievance with unique `GRV-YYYYMMDD-XXXXXX` tracking ID.
- `GET /api/grievances` *(senior | personnel | admin)* — List own grievances (`senior`), assigned grievances (`personnel`), or all grievances with filters `status`, `category`, `priority`, `search` (`admin`).
- `GET /api/grievances/personnel` *(admin)* — List active support personnel for assignment.
- `GET /api/grievances/track/:trackingId` *(senior | personnel | admin)* — Fetch grievance by tracking ID (ownership-enforced).
- `GET /api/grievances/:id` *(senior | personnel | admin)* — Fetch grievance by ID (ownership-enforced).
- `PATCH /api/grievances/:id/assign` *(admin)* — Assign grievance to active `personnel`.
- `PATCH /api/grievances/:id/respond` *(personnel)* — Accept or reject assignment (`decision: "accept" | "reject"`, `note` required on reject).
- `PATCH /api/grievances/:id/progress` *(personnel)* — Update progress (`in_progress` or `resolved`).
- `PATCH /api/grievances/:id/status` *(admin)* — Update status (`under_review`, `resolved`, `closed`, `rejected`).

## AI Voice Assistant (`/api/assistant`)

- `POST /api/assistant/turn` *(senior)* — Bilingual (`en` / `hi`) language detection, intent & draft extraction, status lookup tool execution, and confirmation summary (never registers grievances without confirmation).
- `POST /api/assistant/confirm` *(senior)* — Register confirmed grievance draft via the grievance service and return tracking ID.

## Emergency SOS (`/api/emergencies`)

- `POST /api/emergencies` *(senior)* — Trigger demo SOS alert (`confirmed: true` required) with GPS or manual fallback location (`SOS-YYYYMMDD-XXXXXX`).
- `GET /api/emergencies` *(senior | personnel | admin)* — List own (`senior`), assigned (`personnel`), or all (`admin`) alerts.
- `GET /api/emergencies/:id` *(senior | personnel | admin)* — View SOS alert details (ownership-enforced).
- `PATCH /api/emergencies/:id/assign` *(admin)* — Assign alert to active `personnel`.
- `PATCH /api/emergencies/:id/respond` *(personnel)* — Accept or decline SOS assignment.
- `PATCH /api/emergencies/:id/progress` *(personnel)* — Update status (`responding`, `assistance_provided`).
- `PATCH /api/emergencies/:id/status` *(admin)* — Update status (`acknowledged`, `resolved`, `cancelled`).
- `PATCH /api/emergencies/:id/cancel` *(senior)* — Cancel own active SOS alert.

## Wellness Monitoring (`/api/wellness`)

- `POST /api/wellness/check-ins` *(senior)* — Submit daily wellness check-in (`mood`, `medicinesTaken`, `needsAssistance`, `wantsContact`, `notes`).
- `GET /api/wellness/my` *(senior)* — Get today's check-in, streak, missed days, reminder config, and history.
- `PUT /api/wellness/reminders/me` *(senior)* — Update own reminder schedule (`enabled`, `reminderTime`, etc.).
- `GET /api/wellness/monitoring` *(admin)* — View senior wellness roster and missed/follow-up escalations.
- `POST /api/wellness/evaluate` *(admin)* — Evaluate missed check-ins (`referenceDate?`) and trigger repeated missed check-in escalations (`WEL-YYYYMMDD-XXXXXX`).
- `PUT /api/wellness/reminders/:seniorId` *(admin)* — Configure a senior's reminder & escalation threshold.
- `PATCH /api/wellness/escalations/:id/assign` *(admin)* — Assign wellness follow-up to `personnel`.
- `PATCH /api/wellness/escalations/:id/status` *(admin)* — Acknowledge or resolve escalation.
- `GET /api/wellness/follow-ups` *(personnel)* — List wellness follow-ups assigned to current personnel.
- `PATCH /api/wellness/escalations/:id/follow-up` *(personnel)* — Log follow-up progress (`in_progress`, `resolved`).

## Volunteers, Services & Safety Reports (`/api/volunteers`, `/api/services`, `/api/reports`)

- `GET /api/volunteers/me`, `PUT /api/volunteers/me` *(volunteer)* — View/update volunteer profile, skills, and availability.
- `GET /api/volunteers`, `PATCH /api/volunteers/:userId/approval` *(admin)* — Review and approve/reject/suspend volunteers.
- `POST /api/services` *(senior)* — Create assistance service request (`SRV-YYYYMMDD-XXXXXX`).
- `GET /api/services`, `GET /api/services/:id` *(senior | volunteer | personnel | admin)* — View service requests (ownership-enforced).
- `PATCH /api/services/:id/assign` *(admin)* — Assign service request to an **approved** volunteer or active personnel.
- `PATCH /api/services/:id/respond`, `PATCH /api/services/:id/progress` *(volunteer | personnel)* — Accept/decline and complete tasks.
- `PATCH /api/services/:id/cancel` *(senior | admin)* — Cancel service request.
- `POST /api/reports` *(senior)* — Submit confidential abuse or fraud report (`RPT-YYYYMMDD-XXXXXX`).
- `GET /api/reports`, `GET /api/reports/:id` *(senior | admin | assigned personnel)* — Restricted access (ordinary volunteers receive `403`; senior view redacts internal investigation notes).
- `PATCH /api/reports/:id/investigate` *(admin | assigned personnel)* — Update investigation status and audit trail.

## Notifications & Admin Dashboard (`/api/notifications`, `/api/admin`)

- `GET /api/notifications` *(authenticated)* — Fetch notification history, `unreadCount`, and `total` (`?unreadOnly=true&limit=30`).
- `PATCH /api/notifications/:id/read` *(authenticated)* — Mark a notification as read.
- `PATCH /api/notifications/read-all` *(authenticated)* — Mark all notifications for the current user as read.
- `GET /api/admin/dashboard` *(admin)* — Real-time database metrics with `?dateRange=all|today|7d|30d|custom&startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`.
- `GET /api/admin/users` *(admin)* — List and filter users (`?search=...&role=...&status=...`) plus account summary counts.
- `POST /api/admin/users` *(admin)* — Provision a new account (`senior` | `personnel` | `volunteer` | `admin`) with `mustChangePassword: true` and audit logging.
- `PATCH /api/admin/users/:id` *(admin)* — Update profile fields, role, or account status (`active` | `inactive` | `suspended`); blocks deactivating/demoting the last active administrator.
- `POST /api/admin/users/:id/reset-password` *(admin)* — Issue a new temporary password, revoke active refresh tokens, set `mustChangePassword: true`, and log audit entry.
- `GET /api/admin/audit-logs` *(admin)* — Fetch administrative security audit log entries (`?action=...&limit=...`).

## Digital Senior Citizen Identity (`/api/identity`)

- `GET /api/identity/verify/:token` *(public)* — Non-enumerable QR verification returning only `identityNumber`, `fullName`, `verificationStatus`, `verifiedAt`, `isPlatformVerified`, and government-ID disclaimer.
- `GET /api/identity/me` *(senior)* — Fetch (or lazily initialize) the senior's `SeniorIdentity` card with scannable QR code data URL.
- `PUT /api/identity/me/profile` *(senior)* — Update permitted identity fields (resets `verified` status to `unverified` if core name/DOB changes).
- `PUT /api/identity/me/photo` *(senior)* — Upload or remove profile photograph (validated JPEG/PNG/WebP data URL).
- `POST /api/identity/me/documents`, `DELETE /api/identity/me/documents/:docId` *(senior)* — Upload/delete supporting documents (PDF/image with magic-byte verification).
- `POST /api/identity/me/submit` *(senior)* — Submit completed profile and documents for admin verification review.
- `POST /api/identity/me/qr/rotate`, `POST /api/identity/me/qr/revoke` *(senior)* — Rotate or revoke the active QR verification token.
- `GET /api/identity/admin/list`, `GET /api/identity/admin/:id`, `PATCH /api/identity/admin/:id/verify` *(admin)* — Inspect verification queue/history and approve/reject submissions.
- `POST /api/identity/admin/:id/qr/rotate`, `POST /api/identity/admin/:id/qr/revoke` *(admin)* — Rotate or revoke a senior's QR token.
- `GET /api/identity/:identityId/documents/:docId` *(owning senior or admin only)* — Download/inspect protected supporting documents with audit logging.

## Pension & Government Welfare Services (`/api/welfare`)

- `GET /api/welfare/schemes` *(authenticated)* — Discover active schemes filtered by `category`, `search`, `state`, `district` (admins may pass `includeInactive=true`; seniors may pass `useProfileConsent=true` for consent-gated indicative age/state guidance).
- `GET /api/welfare/schemes/:id` *(authenticated)* — Fetch scheme details and checklist.
- `POST /api/welfare/schemes`, `PATCH /api/welfare/schemes/:id` *(admin)* — Create, update, or activate/deactivate scheme entries.
- `GET /api/welfare/helpers` *(admin)* — List active personnel and approved volunteers eligible for assignment.
- `POST /api/welfare/requests` *(senior)* — Create a `WLF-YYYYMMDD-XXXXXX` application assistance request linked to the senior's `SeniorIdentity`.
- `GET /api/welfare/requests`, `GET /api/welfare/requests/:id` *(senior | assigned helper | admin)* — View permitted assistance requests and statistics (internal notes hidden from seniors).
- `PATCH /api/welfare/requests/:id/assign` *(admin)* — Assign active `personnel` or approved `volunteer`.
- `PATCH /api/welfare/requests/:id/status` *(senior limited to `submitted_by_user` | assigned helper | admin)* — Update workflow status & history.
- `POST /api/welfare/requests/:id/notes` *(assigned helper | admin)* — Append internal coordination notes.
- `POST /api/welfare/requests/:id/documents`, `GET /api/welfare/requests/:requestId/documents/:docId` *(owning senior | assigned helper | admin)* — Upload and download protected supporting documents with audit logging.

## Healthcare Assistance & External Integrations (`/api/healthcare`, `/api/integrations`)

- `GET /api/healthcare/providers` *(authenticated)* — Discover approved healthcare providers (`providerType`, `city`, `search`, optional `?lat=&lng=` distance sort).
- `POST /api/healthcare/providers`, `PATCH /api/healthcare/providers/:id` *(admin)* — Create providers (default `pending`/`unverified`), approve/suspend profiles, update offered services, and explicitly verify credentials.
- `POST /api/healthcare/requests` *(senior)* — Submit `appointment_assistance`, `home_healthcare`, `doctor_consultation`, or `medicine_delivery` requests (`HCR-...` / `MED-...`).
- `GET /api/healthcare/requests`, `PATCH /api/healthcare/requests/:id/status` *(senior | assigned personnel coordinator | admin)* — View and update healthcare/medicine coordination (`volunteers` blocked `403` from clinical/prescription queues).
- `PATCH /api/healthcare/requests/:id/assign` *(admin)* — Assign approved provider and active `personnel` coordinator.
- `POST /api/healthcare/requests/:id/prescriptions`, `GET /api/healthcare/requests/:requestId/prescriptions/:docId` *(owning senior | admin only)* — Protected prescription upload and retrieval.
- `GET /api/integrations`, `POST /api/integrations`, `PATCH /api/integrations/:id`, `POST /api/integrations/:id/execute` *(admin)* — Manage external integration adapters, encrypted auth configs, retry policies, live/demo execution logs, and connection health.

## Data Privacy, Consent & Retention (`/api/privacy`)

- `GET /api/privacy/overview` *(authenticated)* — Current granular consent state, consent history, retention summary, and privacy requests.
- `PUT /api/privacy/consents` *(authenticated)* — Grant or withdraw individual purpose consents (`version`, optional `legal_representative` capacity).
- `GET /api/privacy/export` *(authenticated)* — Download personal data export (DSAR) with password hashes and third-party confidential notes excluded.
- `POST /api/privacy/requests` *(authenticated)* — Submit a `correction` or `deletion` request (`DSR-...`).
- `DELETE /api/privacy/documents/:scope/:docId` *(authenticated owner)* — Delete non-locked supporting documents (`identity` | `welfare` | `prescription`).
- `POST /api/privacy/delete-account` *(authenticated)* — Evaluate legal/safety retention holds and deactivate/erase optional fields when permissible while preserving statutory audit logs.
- `GET /api/privacy/admin/overview`, `PATCH /api/privacy/admin/retention`, `POST /api/privacy/admin/retention/run`, `PATCH /api/privacy/admin/requests/:id` *(admin)* — Configure retention schedules, purge expired ephemeral records (preserving audit logs & safety reports), and review privacy requests.

## Socket.IO Events (Authenticated Cookie Handshake)

- Rooms: `role:<role>` (`role:senior`, `role:admin`, `role:personnel`, `role:volunteer`) and `user:<userId>`.
- Events: `emergency:created`, `emergency:assigned`, `emergency:updated`, `emergency:notification`, `wellness:escalation_created`, `wellness:escalation_updated`, `wellness:notification`, `service:created`, `service:assigned`, `service:updated`, `volunteer:approval_updated`, `safety_report:created` *(admin only)*, `safety_report:updated`, `community:notification`, `notification:new`.
