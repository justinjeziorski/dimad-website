# DIM Point Economy — Discovery & Decisions

Date: 2026-11-29  
Source: `DIM Point Economy.docx` (Cursor master prompt)

## Discovery

| Topic | Finding |
|-------|---------|
| Profile collection | `users/{uid}` (Firebase Auth uid). No separate profiles collection. |
| Existing DIM data in Firestore | None. Balance/tier lived in client `script.js` → `DIM_ENGINE` + `localStorage` (`dimad_tier`). |
| Focus / membership start | `users/{uid}/focus/hours` has `membershipStart` + `log` (seconds by date). Keep for legacy focus UI; new clock uses `clockSessions` / `clockDays`. |
| Auth | App Router + `requireFirebaseUser` (`Authorization: Bearer` / cookie `dimad_fb_token`). Token verified via Identity Toolkit REST (`uidFromIdToken`), not Admin `verifyIdToken`. |
| Admin SDK | `src/lib/firebase/admin.ts` → `getAdminDb()`. |
| Routing | App Router `src/app/api/**/route.ts` only. `runtime = "nodejs"`, `dynamic = "force-dynamic"`. |
| Scheduling | No crons yet. Use **Vercel Cron** (`vercel.json`) + `CRON_SECRET` header. |
| Time zones | City header / `Intl` already used. Added **Luxon** for DST-safe midnight splits. |
| UI | Static dashboard (`dashboard/index.html` + `script.js`) + React islands. Tailwind CDN + lucide-react. |
| Date lib | `date-fns` present; Luxon added for IANA DST clock math. |
| Rules / indexes | `firestore.rules` exists; **no** `firestore.indexes.json` (added). |
| Stripe | Package installed; Connect for user revenue only. No Dimad subscription SKUs yet. |
| `.env.example` | Missing (created). |

## CONFIRM defaults (from doc — change in `src/config/dim-defaults.ts` / Firestore)

| Item | Choice |
|------|--------|
| `depositsBypassWalletLimit` | `false` |
| `cancellationDataRetentionDays` | `0` |
| Free / Launch `walletLimit` | `100_000` |
| Membership status earning/spend rules | As in doc table |
| Active day = cumulative seconds ≥ 300 across sessions that local day | Yes |
| Milestone defer when wallet full | Yes (do not claim / do not forfeit) |
| Cancellation deletes DIM data only (not Auth / profile) | Yes |
| Upgrade deposit mode | `full` |

## Replacements

| Legacy | New |
|--------|-----|
| FREE / EXPLORE / PRO / EXECUTIVE | `free` / `launch` / `premium` / `sovereign` |
| $0 / $9 / $59 / $199 | $0 / $9 / **$39** / $199 (`priceUsdCents`) |
| Multipliers 1 / 1 / 1.15 / 1.50 | **1 / 1 / 3 / 10** |
| Client-minted balance | Server wallet + immutable ledger |
| `200 $DIM/hr` UI copy | Derived: `baseDimPerHour × multiplier` → 4 / 4 / 12 / 40 DIM/hr |

## Ambiguities resolved

1. Stripe checkout creation is out of scope; webhook + freeze/cancel assume Customer/Subscription already exist with `metadata.firebaseUid`.
2. Legacy `DIM_ENGINE` becomes a thin client facade over `/api/dim/*` (demo seed balance removed for logged-in users).
3. Admin claim: Firebase custom claim `admin: true`, granted via `scripts/set-admin.ts`.
