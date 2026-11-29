# dimadOS

Next.js + Firebase dashboard and marketing site.

## dimad Points (DIM) economy

**Edit pricing / rates / milestones in one place:** [`src/config/dim-defaults.ts`](src/config/dim-defaults.ts)

Then seed Firestore (idempotent):

```bash
npm run dim:seed
```

Grant admin claim for `/admin/dim`:

```bash
npm run dim:set-admin -- you@example.com
```

| Tier | Price | Multiplier | DIM/hr | Monthly deposit | Wallet limit |
|------|-------|------------|--------|-----------------|--------------|
| Free | $0 | 1× | 4 | 0 | 100,000 |
| Launch | $9 | 1× | 4 | 1,000 | 100,000 |
| Premium | $39 | 3× | 12 | 10,000 | 500,000 |
| Sovereign | $199 | 10× | 40 | 30,000 | 1,000,000 |

Peg: **1,600 DIM = $1.00 USD**. All amounts are integers. Server writes only via `src/lib/dim/wallet-service.ts`.

Key APIs: `/api/dim/wallet`, `/api/dim/clock/*`, `/api/dim/milestones`, `/api/membership/*`, `/api/stripe/webhook`, `/api/cron/dim-sweep`, `/api/cron/dim-reconcile`.

See [`DIM_DECISIONS.md`](DIM_DECISIONS.md) and [`.cursor/rules/dim-economy.mdc`](.cursor/rules/dim-economy.mdc).

Env vars: [`.env.example`](.env.example) (`FIREBASE_*`, `CRON_SECRET`, `STRIPE_*`).
