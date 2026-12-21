# adultHOOD Senior Mobile App (Flutter)

Senior-citizen-only Flutter application connecting to the adultHOOD Express + MongoDB + Socket.IO backend.

## Included Features (Senior Role Only)
- **Auth & Session:** Sign in, forced first-login password change, persistent HTTP-only cookie jar (`PersistCookieJar`), auto-refresh on `401`, and senior-only role enforcement (blocks `admin`, `personnel`, and `volunteer` accounts).
- **Emergency SOS (Home top priority):** Two-step confirmation, GPS capture with manual landmark fallback, OpenStreetMap (`flutter_map`), live Socket.IO status updates, cancel active SOS, and alert history.
- **Daily Wellness Monitoring:** 4-question check-in, streak & missed days, reminder schedule, and check-in history.
- **Healthcare & Medicine Delivery:** Approved provider directory with search/type/city/distance sorting, request form with inline validation, prescription upload/download, and request cancellation.
- **Pension & Government Welfare:** Central & Rajasthan scheme discovery, indicative eligibility check, official portal links, application assistance requests, and supporting document upload/download.
- **Assistance Services, Grievances & Confidential Safety Reports:** Full submission, tracking ID lookup, live Socket.IO updates, and cancellation where supported.
- **Digital Senior Citizen ID & Profile Details:** Top-bar shortcut to `AHID-...` card, photo upload/remove, QR rotate/revoke, Save/Share card PNG, and live-synced profile update form.
- **Always-On Floating Bilingual AI Voice Assistant (EN / हिं):** Persistent bottom-right mic toggle that opens a compact chat sheet and starts listening (`en_IN` / `hi_IN`), closes via mic toggle or `×` button, TTS replies, quick prompts, text input fallback, and Confirm/Cancel grievance registration.
- **In-App Notifications:** Live unread badge via Socket.IO, unread-only filter, mark read / mark all read.

## Running the App

```bash
cd mobile
flutter pub get

# Uses live Render backend by default (https://adulthood-api.onrender.com)
flutter run

# Or override backend URL (e.g. local development)
flutter run --dart-define=API_BASE_URL=http://localhost:4000
```

## Verification

```bash
flutter analyze
flutter test
```
