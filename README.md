<p align="center">
  <img src="docs/assets/logo.png" alt="BrewLedger" width="120" />
</p>

<p align="center">
  <strong>Open-source brewery operations platform</strong><br/>
  Inventory · Production · Compliance · Taproom — self-hosted on your hardware
</p>

<p align="center">
  <a href="https://github.com/jackjusko/brewledger-oss/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-blue.svg" alt="License: Apache 2.0" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg" alt="Node.js >= 18" /></a>
  <a href="https://vuejs.org/"><img src="https://img.shields.io/badge/vue-3-42b883.svg" alt="Vue 3" /></a>
</p>

# BrewLedger

Open-source brewery operations platform for inventory, production, compliance, and taproom workflows. BrewLedger is licensed under Apache License 2.0 and self-hosted—you run the API server and web console on your own hardware.

Brewery operators use BrewLedger to track what they have, what they brewed, and what they served or removed. Developers can clone the repo, run it locally, fork it, or contribute fixes and improvements.

**Why open source?** BrewLedger was built as a full brewery operations product. Open-sourcing it makes the code a portfolio piece, a reference for other builders, and a starting point for anyone who wants to self-host brewery management software. Bug fixes, docs improvements, and security hardening are especially welcome.

## Screenshots

| Desktop | Desktop | Phone |
|:---:|:---:|:---:|
| ![Desktop console — inventory and operations](docs/assets/desktop-console-1.png) | ![Desktop console — reporting and batches](docs/assets/desktop-console-2.png) | ![Phone — floor workflows](docs/assets/mobile-app-1.png) |

## What's included

| Component | Path | Description |
|-----------|------|-------------|
| API server | `server/` | Express + SQLite backend (auth, sync, ledger, batches, TTB helpers) |
| Web console | `platforms/console/` | Vue 3 app for desktop, tablet and phone; installs from the browser and works offline |

## Features

- **Inventory ledger** — Receive, consume, transfer, and count stock with an append-only transaction history
- **Batch tracking** — Recipes, vessels, readings, milestones, and production-complete workflows
- **TTB Form 5130.9** — Tools to aggregate operational data into form field mappings (not legal advice—see [FAQ](FAQ.md))
- **Serving & taproom** — Tank occupancy, volume tracking, and removal workflows
- **Works offline** — Data is kept on each device (IndexedDB) and syncs with the server when online

## Stack at a glance

| Layer | Technology |
|-------|------------|
| API server | Node.js, Express 5, SQLite |
| Web console | Vue 3, Vite, Tailwind CSS, Dexie (IndexedDB) |
| Auth | Token-based sessions with bcrypt password hashing |

See [ARCHITECTURE.md](ARCHITECTURE.md) for a system overview.

## Documentation

| Document | Description |
|----------|-------------|
| [docs/getting-started.md](docs/getting-started.md) | Full local setup and first-login tour |
| [docs/authentik.md](docs/authentik.md) | Optional sign-in with Authentik, with groups for breweries and roles |
| [docs/README.md](docs/README.md) | Documentation index |
| [ARCHITECTURE.md](ARCHITECTURE.md) | High-level system design |

See [.env.example](.env.example) for all variables.

## Contributing

Pull requests are welcome—especially bug fixes, documentation improvements, and security hardening. This public repository (`main`) is the source of truth for OSS work. See [docs/contributing.md](docs/contributing.md) for setup, test commands, and PR expectations; [GOVERNANCE.md](GOVERNANCE.md) for roles; and the [Code of Conduct](CODE_OF_CONDUCT.md). Use the issue templates when reporting bugs or proposing features.

## License

Apache License 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
