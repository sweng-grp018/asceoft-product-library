<a id="readme-top"></a>

<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/images/lensistry-logo-inverse.png">
    <img src="public/images/lensistry-logo.png" alt="Lensistry" width="420">
  </picture>
</h1>

**See it. Search it. Know it.**

Standalone AI-powered product/SKU catalog and shelf-photo identification proof of concept, built by **DLSU STSWENG Group 18**.

[Overview](#overview) · [Architecture](#architecture) · [Setup](#local-development) · [API](#api-contracts) · [Validation](#validation) · [Gitflow](#gitflow)

</div>

> **Implementation status:** The app uses real NextAuth accounts, an Express API and PostgreSQL through Prisma. The frontend preview mode and its temporary stores have been removed. The grocery dataset contains 23 verified Philippine-market products with pack-specific catalog images. Interface text stays in English. Photo uploads use private S3-compatible storage. Photo recognition stays unavailable until an explicit analysis service is connected. The trained browser detector and email-based password recovery are not shipped.

## Overview

Lensistry helps teams keep product details and photos in one place. Workspace admins maintain products and staff accounts. Staff browse products, save shelf photos and review the results of their current photo search. Visitors can browse products without signing in. A product code identifies one product and pack size.

| Page            | Current behavior                                                                                                                                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview        | Counts and recent products come from PostgreSQL. Available to store managers only.                                                                                                                                                                                  |
| Products        | Search, pagination, create, edit and delete use the API and persist after reload. Staff and managers can add products. Only managers can edit or remove them. The form shows the five-digit `PH-GR-XXXXX` code assigned by the server. Product codes are read-only. |
| Photos          | Staff and managers can save shelf photos, open Photo search to scan shelf photos or run quick product lookups, and review recent shelf and product search history with bounding boxes. Managers can manage reference photos and correct matches.                    |
| Staff           | Managers can list staff, create staff or manager accounts, and reset staff passwords.                                                                                                                                                                               |
| Profile         | Reads and saves the signed-in user’s real name and email.                                                                                                                                                                                                           |
| Browse products | Browse by name, brand, or product code without signing in. Sort by name or date added. Signed-in users can search with a product photo when the embedding service is configured.                                                                                    |
| Sign-up         | Creates a browsing-only account. Staff access is granted by a store manager.                                                                                                                                                                                        |
| Password help   | Directs users to their store manager; no reset email is claimed or sent.                                                                                                                                                                                            |

Overview is at `/overview`. Existing `/dashboard` links redirect there. Signed-in visitors who open `/` or `/sign-in` continue to the home page allowed by their role.

JWT access checks re-read the user’s database role. Password changes invalidate older API tokens. No preview identity or browser-only role can grant access to store data.

In the workspace, **Ctrl+K** or **Command+K** opens product suggestions and page shortcuts. Recently opened suggestions stay in the current browser tab. The profile is available from the name at the bottom of the sidebar.

The sidebar’s **Page guide** explains what each available page does and gives a practical example. You can open pages directly from the guide or copy it as Markdown. On desktop you can drag the navigation divider or resize it with the arrow keys. The app remembers your navigation width and last Photos tab in the browser. The theme starts with your device setting, and the theme button saves your preference.

The **Product photos** tab shows photo previews on paginated cards. Open a card to see its full gallery.

## Architecture

The client-aligned technology stack is:

| Layer                 | Technology                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Frontend/CMS          | **Next.js 16**, React 19, TypeScript 7, Tailwind CSS 4, **Radix UI** via shadcn/ui                                  |
| Main backend          | **Node.js**, **Express 5**, TypeScript, Zod                                                                         |
| HTTP client           | **Axios** for web-to-API calls, presigned image uploads and optional AI service requests                            |
| Database              | **PostgreSQL 18**, **pgvector**, **Prisma ORM 7** and reviewed SQL migrations                                       |
| Authentication        | NextAuth 5 credentials CMS sessions, short-lived **JWT access tokens** for API calls, backend-enforced **RBAC**     |
| Images                | **S3-compatible storage** with presigned uploads (local filesystem service or optional Docker MinIO in development) |
| Product detector      | **YOLO26n**, trained independently on **SKU-110K**; browser integration is pending                                  |
| Standalone inference  | Optional **FastAPI** and **CPU ONNX Runtime** serving YOLO26n and OpenCLIP ViT-B/32 in a separate Vercel project    |
| Browser inference     | Planned: exported **YOLO26n ONNX** detector with **ONNX Runtime Web**, followed by SKU identification from crops    |
| Dependency management | Bun for JavaScript workspace; uv for Python                                                                         |
| Tests/quality         | Node test runner, Python pytest/HTTPX, Oxlint, Oxfmt, Ruff                                                          |

```mermaid
flowchart LR
  V[Public / staff / admin] --> W[Next.js + NextAuth CMS]
  W --> E[Express API + RBAC]
  E --> P[(PostgreSQL / Prisma)]
  E --> S[(S3-compatible bucket)]
  E -. Signed photo references .-> A[Standalone FastAPI inference]
  A --> S
  A --> Y[YOLO26n detection]
  A --> C[OpenCLIP embeddings]
  W -. Planned .-> B[YOLO26n browser detection]
  M[Independent training and ONNX export] -. Versioned detector .-> B
  B -. Object crops .-> I[Separate SKU identification]
```

Express owns data, credential checks, privileged operations and private storage. Next.js pages and Server Actions are the browser-facing interface. All application pages use the API rather than local fixture stores. Photos go directly from the browser to S3 and are registered only after the API verifies the file type and size. The web build and normal web startup run independently of Python, model files and Skaffld CORE. The optional inference service and local PyTorch fallback live under `services/`.

Web and Express application code share the root `src/` directory. The Express workspace is `src/api/`, with `app.ts` for deployment, `index.ts` for local startup, `modules/` for routes, `lib/` for service clients, and `prisma/` for the schema and migrations. It has no nested `src/` directory. The optional Python prototype stays in `services/` as an independent project.

The intended AI workflow is independent training → ONNX export → browser download/cache → object detection → image crops → SKU identification. Publish versioned model artifacts separately from server function bundles. The team's training work is external to this repository; no trained artifact or browser model runner is shipped here. See [the browser inference handoff](docs/browser-inference.md) and [standalone tooling setup](services/README.md).

### Detection and SKU identification

The team's **YOLO26n** model is trained on **SKU-110K** to locate products in shelf images. [SKU-110K](https://docs.ultralytics.com/datasets/detect/sku-110k/) provides bounding boxes for a single generic object class, without per-SKU labels. Detector class IDs therefore do not identify catalog SKUs.

Each detected object is cropped from the original image and passed to a separate SKU-identification step. That step must resolve a crop to a stable catalog SKU or return **Unknown** when no reliable match is available. The legacy OpenCLIP prototype demonstrates embedding-based matching; the browser identification implementation is still pending. Training a detector, indexing reference images and integrating inference are separate tasks.

### Legacy image indexing versus independent training

In the separate product detail flow, administrators can upload JPEG/PNG/WebP reference photos (10 MiB each) and request indexing when inference is configured. FastAPI returns a normalized OpenCLIP embedding per validated reference photo. Prisma stores the vector and model ID, and records `PENDING → PROCESSING → INDEXED` or `FAILED`. Indexing can be retried. PostgreSQL generates a 512-dimensional pgvector column from compatible existing and new embeddings. Matching uses exact cosine distance in PostgreSQL and ranks each product by its closest prepared photo. Existing compatible photos do not require reprocessing.

**Legacy server detection** defaults to the general-purpose `yolo11n.pt` detector, independently of the team's trained YOLO26n model. Each bounding-box crop is embedded with the same OpenCLIP model and compared using cosine similarity to indexed reference embeddings. Similarity below `0.78` yields **Unknown**. This threshold is an **uncalibrated heuristic** and similarity is not a probability. The default YOLO11n has not been trained on the project's SKU labels, so detection coverage can be poor for packaging, crowded shelves or uncommon products. Manual corrections update the stored match and mark it as manually corrected.

**Search by image** on `/search` embeds one uploaded JPG, PNG, or WebP (up to 3 MB) and returns up to eight distinct products with a similarity of at least `0.78`. A signed-in browsing, staff, or manager account can use it. The query photo is processed in memory. Saved shelf and product photos keep their 10 MB upload limit.

These requests run synchronously only when an operator explicitly configures `AI_SERVICE_URL`. With no endpoint, indexing and analysis controls are disabled and the API returns 503 before reading image bytes or changing indexing state. Catalog browsing, sign-in and saved-photo management do not require AI.

## Local development

### Run with local photo storage

1. Run `bun install --frozen-lockfile`.
2. Configure the root `.env` with your PostgreSQL URL and independent `AUTH_SECRET` and `JWT_SECRET` values. Preserve an existing `.env`; do not replace hosted credentials with example values.
3. For the local filesystem-backed S3 service, use `S3_ENDPOINT=http://localhost:9000`, `S3_BUCKET=lensistry` and the local access key and secret `S3RVER`. `WEB_ORIGIN` sets the allowed browser origin. This development service binds only to `127.0.0.1`, requires signed requests, and keeps files in the git-ignored `.local/storage/` directory after restart. It is not a hosted storage service.
4. Run `bun run dev:all` (or `bun run dev:local`) to start storage, Express and Next.js together without Docker. This uses the PostgreSQL database configured in `.env`; it does not start a database, run migrations or seed data. Individual commands are `bun run dev:storage`, `bun run dev:api` and `bun run dev`.
5. Open `/sign-in` and use a real account. The verified existing database already contains a store-manager account; do not reset it merely to run the app. For a new database, follow the reviewed migration and admin setup below.
6. After verifying the target database, run `bun run db:seed-groceries` to add metadata for the 23 Philippine-market groceries. The seed skips existing product codes and leaves account and photo records intact.

After applying the migrations, run `bun run db:backfill-catalog` to preview the import. On a verified database and storage bucket, `bun run db:backfill-catalog --apply` updates the matched legacy names, brands and descriptions and stores the catalog images in S3. The import preserves product codes, record IDs and search history. It accepts a repeat run after a failure. Source listings and image URLs are recorded alongside each product code in [the catalog source list](src/api/scripts/catalog-sources.json).

Product browsing uses catalog images. Photo search uses the separate reference photo collection. For a reviewed import, `--archive-references <file>` accepts a JSON array of reference photo IDs to archive. Archiving preserves the original files and stored metadata and takes the photos out of the active gallery and matching. `--image-directory <dir>` can use locally reviewed WebP files named by product code.

The launcher checks required settings and ports before starting services. Running `bun run dev:all` again while it is active prints the app URL and exits successfully. Stop the original command with Ctrl+C to stop all three services before restarting. If another program occupies a required port, the launcher explains which setting to change and leaves that program running. Stale launcher locks are cleared automatically. Hosted or separately managed S3 storage is used directly; the local storage process starts only for localhost endpoints with the `S3RVER` credentials.

Public registration creates a browsing account, not staff access. A manager adds staff through the Staff page. Password help explains the manager-assisted reset path; email recovery is not implemented.

To switch to a hosted S3-compatible bucket, change the `S3_*` settings in `.env`, configure bucket CORS for the deployed web origin, and restart the API. Existing local objects must be copied with their object keys before their database records can resolve against the new bucket. `.local/` is excluded from Git and deployment uploads. A deployed API cannot use this computer’s localhost storage.

The old `NEXT_PUBLIC_FRONTEND_PREVIEW` switch is no longer used. The UI is English-only, including product codes, date displays and page labels.

### Optional Docker services and first-time database setup

Web prerequisites: Git, **Node.js** for the Express API, **Bun 1.4.3** and Docker Compose (Postgres/MinIO). Python and uv are needed only for optional standalone tooling. Do not put live secrets in version control.

1. Clone the repository, then run `bun install --frozen-lockfile` (use `bun install` when intentionally updating `bun.lock`). Installation generates the Prisma client; this step does not connect to a database or require `DATABASE_URL`.
2. Copy `.env.example` to `.env` at the repository root. Set independent, random **32+ character** values for `AUTH_SECRET` and `JWT_SECRET`; keep `DATABASE_URL`, `S3_*`, `API_URL` and `WEB_ORIGIN` consistent with your services. Leave `AI_SERVICE_URL` unset for normal web development. For Docker MinIO, set the S3 keys to the credentials configured in Compose. The example S3RVER keys belong to the separate filesystem service.
3. For first-time database setup, run `docker compose up -d`, verify `DATABASE_URL`, then run `bun run db:generate` and `bun run db:migrate`. The Compose database image includes pgvector. If you bring your own PostgreSQL instance, make the `vector` extension available to the migration role before applying the migrations. **Migrations modify the specified database**; do not run them against an unverified database.
4. Temporarily set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (at least 12 characters) and optionally `ADMIN_NAME` in your shell or local env; run `bun run db:seed-admin`, then clear those values from shell history/environment where practical.
5. Run `bun run dev:docker` from the repository root. It starts Compose, generates the Prisma client, and runs the web app and Express API. Docker must be installed and running. Open `http://localhost:3000` or `/sign-in`. No Python dependencies or model weights are installed.

Press Ctrl+C to stop the web and API processes. The Docker containers keep running; use `docker compose down` to stop them. If either application process exits, the command stops the other. The command does not run migrations or seed data. For individual processes use `bun run dev` or `bun run dev:api`.

Compose starts PostgreSQL on port **5433** (chosen to avoid a host-installed PostgreSQL on 5432) and MinIO API/console on **9000/9001**, and provisions the `lensistry` bucket. PostgreSQL and bucket provisioning may take a short time to become ready after Compose starts. Set production passwords and persistent storage separately.

The API loads the root `.env`; Prisma CLI configuration reads the same file. The API health endpoint is `GET /health` on port 4000. S3 presigned URLs are generated using the configured `S3_ENDPOINT`; the uploading browser must be able to reach that endpoint. The Express API must also reach it to validate saved files. In hosted deployments configure S3 CORS, private bucket permissions, TLS and actual domain origins. The initial local services are development fixtures, not hardened production configuration. All published ports bind to `127.0.0.1` only.

The Compose stack pins a Bitnami legacy MinIO build (`2025.7.23`) because MinIO withdrew its public container images; replace it with a maintained S3-compatible service before any hosted deployment. `docker compose down` stops the services and keeps data; `docker compose down -v` also deletes the PostgreSQL and MinIO volumes.

The web environment uses `DATABASE_URL`, `API_PORT`, `API_URL`, `WEB_ORIGIN`, `AUTH_SECRET`, `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE` and the `S3_*` settings. Set `AI_SERVICE_URL` and `AI_SERVICE_SECRET` in Express for authenticated ONNX inference. Set only `AI_SERVICE_URL` to use the local PyTorch fallback.

### Hosted database setup

The Prisma schema is in `src/api/prisma/schema.prisma` and reviewed migrations are in `src/api/prisma/migrations/`. Confirm those files exist in the revision you deploy. Release changes to `main` through the team's reviewed Gitflow process.

For a new, empty PostgreSQL database, set `DATABASE_URL` as a server-side secret in the environment that runs the Express API. From a trusted environment with that same database connection and the project dependencies installed, verify the target, then apply the reviewed migrations. The database host must provide pgvector, and the migration role must be able to enable it:

```bash
bun run --cwd src/api db:deploy
```

This runs `prisma migrate deploy`; it does not create the database. For a database that already contains tables or application data, review its migration history and take a backup before applying anything. Do not run the development migration or admin seed against an unverified database.

### Vercel Services configuration

The root `vercel.json` defines two services: public Next.js `app` at the repository root and private Express `api` at `src/api/`, with `app.ts` as its entry point. Next.js owns all public paths, including NextAuth’s `/api/auth/*`. The `app` → `api` binding injects `API_INTERNAL_URL` at function runtime; do not define it yourself. The Python `ai` service and its binding have been removed, and `.vercelignore` excludes standalone tooling and model artifacts. PyTorch, Ultralytics and OpenCLIP are excluded from this deployment configuration. Vercel Services is in beta.

Keep Express private on Vercel. For login and registration, Next.js reads the client IP from Vercel’s `x-vercel-forwarded-for` header and passes it to Express through the private binding. Express uses that IP for rate limiting and falls back to the direct connection address when the header is missing or invalid.

Configure the database, S3, authentication and JWT settings in Vercel for each environment. Prisma client generation does not connect to the database or apply migrations; the running API still requires `DATABASE_URL`. Use hosted PostgreSQL and S3 endpoints and configure S3 CORS, private bucket access and `WEB_ORIGIN` for the deployed domain.

Run `bun run dev:vercel -L` from the repository root for local-only Vercel testing. It installs the Bun workspace once before starting the two Node services, avoiding concurrent installers racing on `node_modules`. Omit `-L` to use a linked Vercel project. Python is not required.

The separate inference project uses `services/onnx_service` as its root. Once configured and validated, Express sends short-lived, authenticated references to private S3 objects. Shelf photos, reference photos and new search uploads go directly from the browser to storage. See the [ONNX deployment and rollback runbook](services/onnx_service/README.md) for preview validation, environment settings and the local fallback.

## API contracts

Express provides JSON endpoints, with Zod validation and role checks at the backend:

| Method       | Path                                   | Role                                                                        |
| ------------ | -------------------------------------- | --------------------------------------------------------------------------- |
| POST         | `/auth/register`                       | Public; creates browsing accounts only                                      |
| GET/PATCH    | `/auth/me`                             | Signed-in; own profile                                                      |
| GET          | `/auth/users`                          | Admin                                                                       |
| PATCH        | `/auth/users/:id/password`             | Admin; staff password reset                                                 |
| POST         | `/auth/login`                          | Public credential exchange (rate limited)                                   |
| POST         | `/auth/users`                          | Admin                                                                       |
| GET          | `/products/summary`                    | Admin; dashboard totals and recent products                                 |
| GET          | `/products`, `/products/:id`           | Public                                                                      |
| GET          | `/products/photos`                     | Staff/admin; paginated photo previews                                       |
| GET          | `/products/image-search/status`        | Public                                                                      |
| POST         | `/products/image-search`               | Signed-in; transient product-photo matching                                 |
| POST         | `/products/image-search/upload`        | Signed-in; presigned PUT for a search photo                                 |
| POST         | `/products/code-preview`               | Staff/admin; signed product code preview                                    |
| POST         | `/products`                            | Staff/admin; server assigns product code                                    |
| PATCH/DELETE | `/products/:id`                        | Admin                                                                       |
| POST         | `/products/:id/images`                 | Admin; returns a presigned S3 PUT URL                                       |
| POST         | `/products/:id/images/complete`        | Admin; validates and records a photo                                        |
| DELETE       | `/products/:id/images/:imageId`        | Admin; deletes a reference photo                                            |
| GET          | `/products/:id/images`                 | Staff/admin; private photo links                                            |
| POST         | `/products/:id/index`                  | Admin; synchronous reference embedding                                      |
| GET/POST     | `/repository`                          | Staff/admin                                                                 |
| POST         | `/repository/:id/complete`             | Staff/admin; validates and records a photo                                  |
| DELETE       | `/repository/:id`                      | Admin                                                                       |
| POST         | `/repository/:id/analyze`              | Staff/admin; YOLO and matching                                              |
| GET          | `/repository/searches/recent`          | Staff: own searches; Admin: `?scope=mine\|all`; `?kind=all\|shelf\|product` |
| PATCH        | `/repository/searches/:id/matches/:id` | Admin; manual correction                                                    |

To save the code shown in the form, send the preview token as `codeToken` when creating the product. The API rejects caller-supplied `sku` values on create and edit.

Images are stored in S3-compatible storage; only object keys and metadata are stored in PostgreSQL. JWT validation verifies issuer, audience, expiry and the current user/role in the database. Direct API access cannot bypass these checks. NextAuth sessions provide the browser interface. Public sign-up creates a real PUBLIC browsing account; manager-created accounts use STAFF or ADMIN. The API rechecks database roles and credential versions on every protected request.

## Validation

From the repository root:

```bash
bun run lint
bun run format:check
bun --bun next typegen
bun run typecheck
bun run typecheck:api
bun run test:web
bun run test:api
bun run build
```

API type checking also generates the Prisma client, including after an install that skipped lifecycle scripts. Web CI has no Python job. Standalone Python tooling has its own workflow, `.github/workflows/ai-tools.yml`, triggered manually or by changes to `services/**` or that workflow on the configured branches and pull requests; it installs lightweight test dependencies. See `services/README.md` for local commands. Model export and browser inference need separate validation with the team’s weights and representative product images. AI accuracy benchmarks are pending; a passing static build or mocked unit tests do **not** prove production readiness.

### Playwright browser tests

If the local website is running, stop `bun run dev:all` with Ctrl+C in its terminal. Run these commands from the repository root in one PowerShell terminal.

```powershell
docker compose up -d --wait postgres
bun run test:qa --headed
bun run test:qa:report
```

On a fresh checkout, install dependencies with `bun install --frozen-lockfile` and the browser with `bunx playwright install chromium` first. The QA runner applies migrations to the local `lensistry_qa` database on port 5433, starts the website, API and photo storage, and runs all nine feature areas. Photo-search tests use a local mock AI service and also exercise the app with AI disabled. Omit `--headed` for headless Chromium. The last command opens the combined HTML report, including failed assertions and their screenshots.

**Proposed POC acceptance gates (to confirm with client; none measured yet):** evaluate a held-out, SKU-stratified set of annotated shelf photos including lookalike packaging, occlusion, varying angles and lighting; target detector `mAP@0.5 ≥ 0.75` and recall `≥ 0.80`; top-1 SKU identification accuracy `≥ 0.90` on correctly detected known objects; unknown-product false acceptance `≤ 5%`. Also report end-to-end precision/recall, error by SKU and camera-angle subgroup, latency p50/p95, and manual-correction rate. Calibrate the matching threshold only on a validation split, then freeze it for test data.

QA account setup verifies the authenticated session separately from navigation, with an explicit 30-second deadline for each step. If setup fails, `.local/qa-setup/` contains a masked screenshot and `diagnostics.json` identifying the phase, role, failed step, session status, request statuses and browser errors. Passwords, cookies, access tokens and response bodies are not recorded. GitHub Actions runs accounts and browsing in one job and splits workflows across two more jobs. Each job has a separate PostgreSQL service and uses a prebuilt container that matches the Playwright version in the lockfile. An exact dependency cache hit reuses Bun and the installed workspace dependencies. On a miss, the job installs them from the pinned Bun version and frozen lockfile. Download the relevant `playwright-report-*` artifact and inspect `qa-setup/` for setup failures or `qa-report/index.html` for test failures. The Playwright QA check requires all three jobs to pass and runs separately from CI Gate.

## Roadmap and limitations

Remaining work includes connecting and evaluating the team’s trained browser detector, implementing crop-based product identification and email-based account recovery, and verifying the final hosted deployment. Photo search does not show synthetic boxes or scores. The optional legacy server service is enabled only with `AI_SERVICE_URL`. Account and catalog flows require the configured database and running API; photo flows also need reachable object storage. Cleanup of abandoned saved-photo uploads, natural-language retrieval and versioned Skaffld integration remain outside the implemented scope. See `docs/browser-inference.md` for the model handoff. A passing build does not establish deployment readiness or model accuracy.

## Gitflow

Use `feature/*` branches from `development`, propose pull requests back to `development`, and require passing CI, QA review and at least one approval before merge. Promote `development` directly to `main` via pull request, while `hotfix/*` handles urgent mainline fixes (automatically opening a sync PR back to `development` after merge via `.github/workflows/hotfix-sync.yml`). Never push directly to the protected `main` or `development` branches. Fast gating (`.github/workflows/ci.yml`) checks lint, formatting, web/API types, unit tests and the web build on pull requests and `hotfix/**` pushes; Integration CI (`.github/workflows/integration-ci.yml`) runs build verification and Playwright QA on `development` and `main` pushes and non-hotfix `main` pull requests; standalone Python tooling is checked separately; configure branch protections in GitHub separately.

## Contributing

Keep web and Express application code under `src/`. Use the simplest direct implementation for each code file: focused functions, clear names and only the helpers needed by current behavior. Work in small vertical feature slices, validate inputs and RBAC on every server boundary, never commit credentials, model weights or customer images, and document tests and integration limitations in PR descriptions. Review database migrations against the targeted database before applying.

<!-- TEAM -->

## Team

**De La Salle University–Manila**  
**College of Computer Studies**  
**STSWENG Group 18 · Term 1, A.Y. 2026–2027**

| Team member            | Email                              | Section | Primary role  | Secondary role |
| ---------------------- | ---------------------------------- | ------- | ------------- | -------------- |
| Carlo Gabriel Barreo   | <carlo_barreo@dlsu.edu.ph>         | S06     | QA            | Ops            |
| Hadjj Garcia           | <hadjj_garcia@dlsu.edu.ph>         | S06     | Analyst       | —              |
| John Benedict Garcia   | <john_benedict_garcia@dlsu.edu.ph> | S03     | Developer     | QA             |
| James Ryan Guinto      | <james_guinto@dlsu.edu.ph>         | S06     | Analyst       | QA             |
| Kim Francis Herrera    | <kim_herrera@dlsu.edu.ph>          | S06     | Ops           | Product Owner  |
| Rintaro Iwata          | <rintaro_iwata@dlsu.edu.ph>        | S06     | Developer     | Ops            |
| James Benedict Marquez | <james_marquez@dlsu.edu.ph>        | S06     | Product Owner | Analyst        |
| Bryce Jeswin See       | <bryce_see@dlsu.edu.ph>            | S03     | QA            | Ops            |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- LICENSE -->

## License

**Proprietary / All Rights Reserved.**

This project and its source code, documentation, designs, models, and assets are proprietary. No part may be copied, modified, distributed, sublicensed, or used in any form without prior written permission from the copyright holder. Access to this repository does not grant any license or ownership rights.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- CONTACT -->

## Contact

For project-related questions, contact the **STSWENG Group 18** maintainers through the project's GitHub repository once its location and issue-reporting process have been published. Client contact details are intentionally not included in this public-facing README.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- ACKNOWLEDGMENTS -->

## Acknowledgments

- **De La Salle University–Manila, College of Computer Studies** — academic project setting.
- **Project client and reviewers** — requirements and feedback informing the product proposal and development plan.
- **[Best-README-Template by othneildrew](https://github.com/othneildrew/Best-README-Template)** — README structure adapted from [`BLANK_README.md`](https://github.com/othneildrew/Best-README-Template/blob/main/BLANK_README.md).

<p align="right">(<a href="#readme-top">back to top</a>)</p>
