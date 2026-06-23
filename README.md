# Amina Lead Finder (aminaspeace.com)

Internal CRM and lead-discovery tool for **Pure Capital** — find commercial businesses from public map/listing data, score loan intent from public websites, and manage outreach in a pipeline. Voluntary application forms capture real applicants (not scraped).

---

## Tech stack

| Layer | Technology |
|--------|------------|
| **Frontend language** | TypeScript |
| **UI framework** | React 19 |
| **Routing** | React Router 7 |
| **Build / dev server** | Vite 6 |
| **Styling** | Tailwind CSS 4 (`@tailwindcss/vite`) + custom CSS variables in `src/index.css` |
| **Backend language** | Python 3.12+ |
| **API framework** | FastAPI |
| **ASGI server** | Uvicorn |
| **ORM** | SQLAlchemy 2 (async) |
| **Database driver** | asyncpg |
| **Database** | PostgreSQL 16 |
| **HTTP client (scraping)** | httpx |
| **HTML parsing (server)** | BeautifulSoup + lxml |
| **Auth** | JWT sessions + bcrypt password hashes |
| **Containers** | Docker Compose (`db` + `api`) |
| **Production web** | Nginx (static SPA + reverse proxy to API) |

There is no separate mobile or native app — one SPA and one REST API.

---

## High-level architecture

```mermaid
flowchart LR
  subgraph browser [Browser]
    SPA[React SPA]
    Worker[Enrichment Web Worker]
    GPU[WebGPU / CPU scoring]
    SPA --> Worker
    Worker --> GPU
  end
  subgraph server [NYC-Lab server]
    Nginx[Nginx]
    API[FastAPI]
    DB[(PostgreSQL)]
    Nginx --> SPA
    Nginx --> API
    API --> DB
  end
  subgraph external [Public sources]
    OSM[OpenStreetMap / Overpass]
    Web[Business websites]
  end
  SPA -->|/api/v1| Nginx
  API --> OSM
  API -->|fetch HTML| Web
  SPA -->|page snapshots + parse| Worker
```

**Split of work:** Map discovery and polite HTTP fetches run on the **server**. HTML parsing, loan-intent scoring, and batch enrichment often run in the **browser** (Web Workers; WebGPU when available) so heavy CPU stays off the API.

---

## Repository layout

```
aminaspeace.com/
├── src/                    # Frontend (TypeScript / React)
│   ├── pages/              # Route-level screens
│   ├── components/         # Shared UI (Layout, forms, LeadIntelPanel, …)
│   ├── lib/                # API client, auth, enrichment, loan scoring helpers
│   ├── workers/            # enrichment.worker.ts — off-main-thread parsing
│   ├── App.tsx             # Routes
│   ├── main.tsx            # Entry
│   └── index.css           # Global + admin/pipeline/finder styles
├── backend/
│   └── app/
│       ├── main.py         # FastAPI app, middleware, lifespan
│       ├── api/v1/         # REST routers (auth, leads, crm, inquiries, public)
│       ├── core/           # config, database, security, rate limits
│       ├── models/         # SQLAlchemy models
│       ├── schemas/        # Pydantic request/response models
│       └── services/       # Business logic, scrapers, scoring
├── deploy/                 # nginx, migrations, full-deploy.sh, SECURITY.md
├── public/                 # Static assets (logo, favicon)
├── scripts/                # dev.sh, db-tunnel.sh
├── docker-compose.yml      # Postgres + API on server
├── vite.config.ts          # Dev proxy /api → localhost:8000
└── package.json
```

---

## Frontend (developer view)

### Entry and routing

- `src/main.tsx` mounts the app; `src/App.tsx` defines routes.
- **Public:** `/login`, `/apply/personal`, `/apply/business`.
- **Protected** (team login required): `/`, `/finder`, `/crm`, `/calculator`, `/applications`, `/compliance`.

### Pages

| Path | File | Purpose |
|------|------|---------|
| `/finder` | `FinderPage.tsx` | Configure search (location, product, scan depth), run jobs, view results |
| `/crm` | `CrmPage.tsx` | Pipeline table, bulk select/delete, CSV export, copy emails, lead detail |
| `/applications` | `ApplicationsPage.tsx` | Voluntary applicants + Pure Finance sync |
| `/calculator` | `LoanCalculatorPage.tsx` | Term / MCA calculators |
| `/` | `HomePage.tsx` | Dashboard |
| `/compliance` | `CompliancePage.tsx` | Compliance notes |

### Important `src/lib/` modules

| Module | Role |
|--------|------|
| `api.ts` | Typed `fetch` wrapper, JWT header, CRM/leads/search/export endpoints |
| `auth.tsx` | Login state, token storage |
| `runClientEnrichment.ts` | Orchestrates snapshot fetch → worker parse → GPU batch → save |
| `clientEnrichment.ts` | Parses HTML snapshots in the worker |
| `leadIntel.ts` | Resolve email/phone from enrichment; intel helpers |
| `loanIntercept.ts` / `loanCatalog.ts` | Loan-type detection and labels (client + shared logic) |
| `bulkEmail.ts` | Collect addresses, format comma-separated **To** field for bulk mail |

### Scan depth (Find leads)

| UI mode | Server job | Browser |
|---------|------------|---------|
| **Quick** | Saves map listings only | No website scan |
| **Standard** | Fetches homepage + key loan paths (~6 pages/site) | Parses + scores on device |
| **Deep** | Same + same-domain crawl metadata | Parses + scores; more pages (~14) |

Controlled by `client_enrichment` and `deep_web_scan` on `POST /api/v1/leads/search` and `deep_web_scan` on `POST /api/v1/leads/page-snapshots`.

---

## Backend (developer view)

### API surface (`/api/v1`)

| Router | File | Notes |
|--------|------|--------|
| `auth` | `auth.py` | Login, session JWT |
| `leads` | `leads.py` | Search jobs, list businesses, CSV export, page snapshots, enrich-batch |
| `crm` | `crm.py` | Pipeline leads, manual add, bulk delete, pipeline stats, CRM CSV export |
| `inquiries` | `inquiries.py` | Applicant records |
| `public` | `public.py` | Public apply forms, opt-out, health-adjacent endpoints |

Protected routes use `require_team_user` + per-minute rate limits. Public routes use stricter `enforce_public_rate_limit`.

### Services (`backend/app/services/`)

| Area | Modules | Role |
|------|---------|------|
| **Discovery** | `lead_finder.py`, `scraper/overpass.py`, `scraper/broad_discovery.py`, `scraper/geocoder.py` | OSM/Overpass search, dedupe, job runner |
| **Enrichment** | `scraper/website_enricher.py`, `scraper/page_snapshots.py`, `scraper/domain_crawler.py` | Fetch public HTML, robots-aware, loan-path crawl |
| **Intelligence** | `loan_intercept.py`, `loan_catalog.py`, `intelligence.py`, `scoring.py` | Signals, intercept score, lead score |
| **Integrations** | `pure_finance_sync.py` | Read-only ingest from Pure Finance submissions mount |

### Data models (`backend/app/models/`)

- `business.py` — leads + CRM fields (`crm_status`, notes, assignment, `enrichment` JSONB)
- `inquiry.py` — voluntary applications
- `outreach.py` — activity log
- `audit.py` — audit trail
- `pure_finance_application.py` — synced applications

Postgres init runs via SQLAlchemy `init_db()` on startup; extra columns may need SQL under `deploy/migrate-*.sql`.

---

## Authentication and security

- Team users authenticate with username + **bcrypt** hash (`AMINA_AUTH_PASSWORD_HASH` in `.env`).
- Sessions are signed JWTs (`AMINA_SESSION_SECRET`, 32+ chars in production).
- Production: `PRODUCTION_HARDENING`, `REQUIRE_BCRYPT_AUTH`, `DISABLE_API_DOCS`, trusted hosts, security headers, login lockout, body size limits.
- Details: [deploy/SECURITY.md](deploy/SECURITY.md).

---

## Local development

Your machine does not need Docker if the stack runs on the server.

### Option A — Full deploy to NYC-Lab (recommended)

```bash
npm run deploy
```

Runs `deploy/full-deploy.sh`: build SPA, rsync, `docker compose up`, publish static to `/var/www/aminaspeace.com`.

### Option B — UI locally, API + DB on server

```bash
# Terminal 1: Postgres tunnel
npm run dev:db-tunnel

# Terminal 2: API (local venv — see scripts/dev.sh)
npm run dev:api

# Terminal 3: Frontend (proxies /api to port 8000)
npm run dev
```

### Option C — SSH + Docker on server only

```bash
ssh btech-server@137.184.138.192
cd ~/apps/aminaspeace && docker compose up -d --build
```

**Server ports:** Postgres `127.0.0.1:5433`, API `127.0.0.1:8001` (container 8000). Nginx serves `https://aminaspeace.com` and proxies `/api/` to the API.

### Environment

Copy [.env.example](.env.example) to `.env` on the server. Generate auth with:

```bash
./deploy/setup-team-auth.sh
```

---

## Build and scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite dev server (default :5173) |
| `npm run build` | `tsc -b` + production bundle → `dist/` |
| `npm run preview` | Preview production build |
| `npm run deploy` | Full remote deploy |
| `npm run dev:api` | Local FastAPI via `scripts/dev.sh` |
| `npm run dev:db-tunnel` | SSH tunnel to remote Postgres |

Backend (in venv):

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

---

## Production URLs

| Resource | URL |
|----------|-----|
| Site | https://aminaspeace.com |
| Health | https://aminaspeace.com/health |
| API (proxied) | https://aminaspeace.com/api/v1/… |
| OpenAPI | Disabled in production (`DISABLE_API_DOCS=true`) |

---

## Compliance and data sources

- Business discovery uses **public** map/listing and website data with robots.txt respect and rate limits.
- **Applicants** come only from voluntary forms (`/apply/personal`, `/apply/business`) — not scraped.
- See [docs/COMPLIANCE.md](docs/COMPLIANCE.md).

---

## Loan applicants vs. loan seekers

| Concept | Source | Where in app |
|---------|--------|----------------|
| **Applicants** | Form submissions | Sidebar **Applicants**, public `/apply/*` |
| **Loan seekers** | Public website signals (intent keywords, apply pages) | **Find leads**, **Pipeline** badges, intercept scores |

### Server maintenance (migrations + auth)

```bash
cd ~/apps/aminaspeace
./deploy/setup-team-auth.sh
docker compose exec -T db psql -U leads -d leads_crm < deploy/migrate-applicants.sql
docker compose up -d --build
```

Apply other `deploy/migrate-*.sql` files when upgrading an existing database.

## Queen Advance CRM preview

Client demo CRM lives at `/queenadvance/`. Source: `../field-crm`. Deploy with `field-crm/deploy/publish-queenadvance.sh`. Nginx block is in `deploy/nginx-aminaspeace.conf`.
THIS CODE IS OWNED BY RANDAL CHACON
