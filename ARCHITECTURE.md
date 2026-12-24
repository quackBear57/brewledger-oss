# BrewLedger Architecture

High-level overview of the open-source BrewLedger stack.

- [docs/getting-started.md](docs/getting-started.md) — Local setup and first login
- [docs/deployment.md](docs/deployment.md) — Production checklist
- [docs/SYSTEMS-AND-IMPLEMENTATION-DIAGRAM.md](docs/SYSTEMS-AND-IMPLEMENTATION-DIAGRAM.md) — Detailed Mermaid diagrams

## Components

```mermaid
flowchart LR
  subgraph clients [Clients]
    Console[Console: installable web app\nVue 3 + IndexedDB]
  end

  subgraph server [Server]
    API[Express API\nport 3000]
    DB[(SQLite)]
  end

  subgraph optional [Optional integrations]
    Stripe[Stripe billing]
    QBO[QuickBooks Online]
    SES[AWS SES email]
    AI[OpenRouter AI]
  end

  Console -->|REST + sync| API
  API --> DB
  API -.-> Stripe
  API -.-> QBO
  API -.-> SES
  API -.-> AI
```

## Repository layout

| Path | Role |
|------|------|
| `server/` | Express backend, SQLite, auth, sync API, TTB helpers |
| `platforms/console/` | Installable web app for desktop, tablet and phone; works offline (inventory, batches, reports, settings) |
| `docs/` | Architecture diagrams |

## Data model (core)

- **Immutable ledger** — append-only `ledger_entries`; corrections via reversal entries.
- **On-hand cache** — derived from ledger for fast inventory queries.
- **Batches** — recipes, milestones, vessels, packaging runs tied to production.
- **Breweries (`orgs`) and people** — `memberships` says who belongs to which brewery, as `admin` or `user`. A session is for one brewery; switching starts a new one. The server checks the membership on every request, so removing someone takes effect at once.

## Sync

Clients work against IndexedDB (Dexie) and exchange changes through `POST /api/sync`. Each brewery and user has a separate database on the device.

- **Order** — database triggers give every synced row the next number from `sync_state`. The client stores the last number it saw (`cursor`) and reads forward from it in pages. A new device receives the full ledger.
- **Results** — the server answers for each pushed record: `applied`, `conflict` or `rejected`, with a reason. The client saves the answers, the new records and the cursor in one transaction.
- **Conflicts** — an edit carries the version it was based on. If the server has moved on, the server's copy wins and the edit goes to **Needs attention** (`/sync-issues`), where the user keeps either version.
- **Retries** — resending after a lost response is safe; the server recognises its earlier write.

Clients that send `lastSyncTimestamp` instead of `cursor` still get the older timestamp-based behaviour. Server code: `server/lib/sync.js`. Client code: `platforms/console/src/services/SyncService.js`.

## Auth

With `OIDC_*` set, `server/lib/oidc.js` adds sign-in through Authentik: the server exchanges the code (PKCE, state, nonce), maps groups to `memberships` rows with source `sso`, and hands over a normal session through a one-time HttpOnly cookie. Rows with source `manual` are never touched by groups. See [docs/authentik.md](docs/authentik.md).

Register/login → session token stored client-side → `Authorization: Bearer` on API requests. Optional `MASTER_PASSWORD` env for admin testing only (leave unset in production).

## TTB

Console `TTBFormService` aggregates ledger and batch data into Form 5130.9 field mappings. PDF export via `pdf-lib`. Not legal advice — operator responsible for filings.

## Deployment notes

- Default local: HTTP on port 3000, console on 5174. See [docs/getting-started.md](docs/getting-started.md).
- Production: set `TLS_KEY_PATH` / `TLS_CERT_PATH`, build console (`npm run build`), point `STATIC_DIR` at `platforms/console/dist`. See [docs/deployment.md](docs/deployment.md).
- Blog subsystem removed from OSS release — no `/blog` routes.

## Removed from OSS release

- Editorial blog ("The Ledger") and `blogrip/` demo
- Internal `changes/` analysis docs
- Production secrets (`.env` only, never committed)
