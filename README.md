# Neo Bank

[![CI](https://github.com/Amirmahdiii82/neo-bank/actions/workflows/ci.yml/badge.svg)](https://github.com/Amirmahdiii82/neo-bank/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=next.js&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-8.2-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

A production-grade TypeScript monorepo for a digital banking onboarding and KYC platform. Built with **NestJS**, **Next.js (App Router)**, **React + Vite**, **PostgreSQL 18 (MikroORM v7 + native UUIDv7)**, **Redis (atomic Lua scripts)**, and **S3-compatible object storage**, orchestrated with **pnpm workspaces** and **Turborepo**.

---

## Architecture Overview

```mermaid
flowchart LR
    subgraph Clients["Client Applications"]
        WEB["apps/web<br/>Next.js 16 (:3000)"]
        ADMIN["apps/admin<br/>Vite + React 19 (:5173)"]
    end

    subgraph API["Core Banking Onboarding API — apps/api (:3001)"]
        HTTP["HTTP Boundary<br/>Request-ID · ETag · Envelope · RFC 9457"]
        GUARD["Security Layer<br/>Opaque Bearer Guard · Throttler · Idempotency"]
        SM["Enrollment Engine<br/>Deterministic State Machine · Argon2id · i18n"]
        KYC["Video KYC Pipeline<br/>Presigned Intents · Lease Lock · ffprobe"]
    end

    subgraph Infra["Stateful & Observability Infrastructure"]
        PG[("PostgreSQL 18<br/>MikroORM · UUIDv7")]
        REDIS[("Redis 8.2<br/>Atomic Lua Scripts")]
        S3[("S3 Object Storage<br/>Staging & Verified Media")]
        OBS["Grafana + Loki + Alloy<br/>Structured Pino Logs (:3002)"]
    end

    WEB -.-> HTTP
    ADMIN -.-> HTTP
    HTTP --> GUARD --> SM --> KYC
    GUARD <--> REDIS
    SM <--> PG
    SM <--> REDIS
    KYC <--> S3
    KYC <--> PG
    API --> OBS
```

### Applications

| Workspace    | Stack                                         | Default Port | Purpose                                                     |
| ------------ | --------------------------------------------- | ------------ | ----------------------------------------------------------- |
| `apps/api`   | NestJS 12 (`NodeAdapter`), SWC, MikroORM, ESM | `3001`       | Core onboarding API, OTP auth, state machine, and video KYC |
| `apps/web`   | Next.js 16.5 (App Router), React 19           | `3000`       | Customer-facing digital banking onboarding portal           |
| `apps/admin` | Vite 8, React 19                              | `5173`       | Internal compliance & KYC enrollment review console         |

---

## Engineering & Security Highlights

- **Zero-Plaintext OTP & Challenge Identity Binding**: Six-digit SMS OTPs are hashed with **HMAC-SHA-256** bound to a per-issuance challenge UUID and verified in Node.js via `crypto.timingSafeEqual`. Atomic Redis Lua scripts enforce rolling 60-minute quotas, 120-second cooldowns, and brute-force lockouts without race windows.
- **Scoped Opaque Session Tokens**: Successful OTP verification mints 256-bit cryptographically random Bearer tokens stored only as **SHA-256 digests** in Redis, capped at 5 concurrent active sessions per enrollment (`enrollment:progress`, `enrollment:advance`).
- **Deterministic Onboarding State Machine**: Pure domain state machine governing `INITIAL → IN_PROGRESS → PENDING_REVIEW` (plus `APPROVED`, `REJECTED`, `EXPIRED`) across 8 ordered steps (`NATIONAL_CODE`, `FULL_NAME`, `BIRTH_DATE`, `REFERRAL_CODE`, `USERNAME`, `PASSWORD`, `OCCUPATION`, `VIDEO_VERIFICATION`).
- **Concurrency & Data Integrity**: Combines pessimistic `FOR UPDATE` row locks, inherited optimistic locking (`version`), PostgreSQL partial unique indexes (`WHERE status <> 'EXPIRED'`) for automatic identifier release upon 24-hour expiration, and database-level `CHECK` constraints (including native PostgreSQL 18 `uuidv7()` public identifiers).
- **DoS-Hardened Password Hashing**: Passwords are verified for ownership first and hashed using **Argon2id** (OWASP parameters: 19 MiB memory, time cost 2) behind an in-process counting semaphore to bound peak memory under burst load, paired with a heap/RSS **Memory Protection Guard** that sheds load (`503`) before OOM.
- **Direct-to-S3 Video KYC Verification**: Issues time-bounded presigned S3 `POST` policies into a `staging/` prefix, acquires a pessimistic database processing lease, downloads and inspects media streams with `ffprobe` (container, codec, dimensions, duration), promotes verified recordings to `videos/YYYY/MM/DD/`, and provides a CLI reconciliation job for orphaned objects.
- **Contract-First HTTP & Bilingual i18n (`en` / `fa`)**: Uniform JSON success envelope, **RFC 9457 Problem Details** (`application/problem+json`) error responses, weak ETag / `If-None-Match` (`304`) conditional GETs, Redis-backed HTTP `Idempotency-Key` replay, and full English/Persian localization.

---

## Repository Structure

```text
neo-bank/
├── apps/
│   ├── api/                  # NestJS 12 backend (ESM, SWC, MikroORM, Redis, S3, Vitest)
│   ├── web/                  # Next.js 16 customer portal (standalone Docker output)
│   └── admin/                # Vite 8 + React 19 internal operations console
├── docker/                   # Dev, production, pgAdmin, MockServer & monitoring Compose stacks
├── monitoring/               # Grafana, Loki, and Grafana Alloy log pipeline configuration
├── docs/                     # Architecture, API reference, security, storage & Docker guides
├── .github/workflows/ci.yml  # Automated format, lint, typecheck, build & unit test pipeline
├── package.json              # Root workspace scripts & tooling (Turborepo, Oxlint, Oxfmt)
└── turbo.json                # Task dependency graph & caching configuration
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 22` (Node `24` LTS recommended; see `.nvmrc`)
- **pnpm** `>= 10`
- **Docker** & **Docker Compose** (required for PostgreSQL 18, Redis 8.2, S3/Silo object storage, and integration test tiers)

### Local Installation

```bash
# 1. Install all workspace dependencies
pnpm install

# 2. Create the API development environment file
cp apps/api/env/.env.example apps/api/env/.env.development

# 3. Build all workspaces
pnpm build

# 4. Run unit tests (no Docker required)
pnpm --filter @neo-bank/api test
```

### Running with Docker Compose

To launch the complete local stack (API with hot-reload, Web, Admin, PostgreSQL 18, Redis 8.2, Redis Insight, pgAdmin, S3/Silo, and MockServer):

```bash
cp docker/env/.env.docker.example docker/env/.env.docker.dev
cp docker/env/.env.monitoring.example docker/env/.env.monitoring

pnpm docker:dev
```

Optional centralized observability stack (**Grafana** at `http://localhost:3002`, **Loki**, and **Grafana Alloy**):

```bash
pnpm docker:monitoring
```

---

## Workspace Scripts

| Command              | Description                                                                |
| -------------------- | -------------------------------------------------------------------------- |
| `pnpm dev`           | Run all workspace development servers concurrently via Turborepo           |
| `pnpm build`         | Compile `apps/api` (SWC), `apps/web` (Next.js), and `apps/admin` (Vite)    |
| `pnpm lint`          | Run `oxlint` across all workspaces                                         |
| `pnpm format`        | Format the entire repository using `oxfmt`                                 |
| `pnpm format:check`  | Verify code formatting across all workspaces                               |
| `pnpm typecheck`     | Run strict TypeScript (`tsc --noEmit` / `tsc -b`) across all workspaces    |
| `pnpm test`          | Run unit, E2E, Redis, and PostgreSQL test suites (integration uses Docker) |
| `pnpm test:e2e`      | Run API end-to-end HTTP contract tests via Supertest + Testcontainers      |
| `pnpm test:redis`    | Run Redis Lua & fault-injection (Toxiproxy) integration tests              |
| `pnpm test:db`       | Run PostgreSQL 18 schema, constraint & migration parity integration tests  |
| `pnpm test:coverage` | Run API unit tests with V8 coverage report (`apps/api/coverage/`)          |
| `pnpm docker:dev`    | Start the full Docker development stack in the background                  |
| `pnpm docker:prod`   | Build and start the multi-stage production Docker stack                    |
| `pnpm clean`         | Remove all build outputs (`dist/`, `.next/`)                               |

---

## API Overview

In development (`APP_ENV=development`), interactive OpenAPI / Swagger documentation is served at `http://localhost:3001/docs` (raw spec at `/docs/json`).

| Method | Endpoint                                                                                         | Auth / Guard                     | Summary                                          |
| ------ | ------------------------------------------------------------------------------------------------ | -------------------------------- | ------------------------------------------------ |
| `GET`  | `/health`                                                                                        | Public                           | Liveness probe (`ok` / `degraded`, HTTP 200)     |
| `GET`  | `/health/ready`                                                                                  | Public                           | Strict readiness probe (`200` or `503`)          |
| `GET`  | `/problems/application-error`                                                                    | Public                           | RFC 9457 Problem Type reference page             |
| `POST` | `/api/v1/enrollments/challenge`                                                                  | `Idempotency-Key` + Throttle     | Request an SMS OTP challenge (`202 Accepted`)    |
| `POST` | `/api/v1/enrollments/verify`                                                                     | Throttle                         | Verify OTP and issue scoped opaque Bearer token  |
| `GET`  | `/api/v1/enrollments/:publicId/progress`                                                         | `Bearer` (`enrollment:progress`) | Retrieve current enrollment status and step      |
| `GET`  | `/api/v1/enrollments/occupations`                                                                | `Bearer` (`enrollment:advance`)  | List approved occupation catalog                 |
| `POST` | `/api/v1/enrollments/:publicId/step/national-code`                                               | `Bearer` (`enrollment:advance`)  | Submit Iranian national ID (checksum validated)  |
| `POST` | `/api/v1/enrollments/:publicId/step/full-name`                                                   | `Bearer` (`enrollment:advance`)  | Submit legal first and last name                 |
| `POST` | `/api/v1/enrollments/:publicId/step/birth-date`                                                  | `Bearer` (`enrollment:advance`)  | Submit birth date (`YYYY-MM-DD`)                 |
| `POST` | `/api/v1/enrollments/:publicId/step/referral-code`                                               | `Bearer` (`enrollment:advance`)  | Submit optional referral code                    |
| `POST` | `/api/v1/enrollments/:publicId/step/username`                                                    | `Bearer` (`enrollment:advance`)  | Reserve unique normalized username               |
| `POST` | `/api/v1/enrollments/:publicId/step/password`                                                    | `Bearer` (`enrollment:advance`)  | Set account password (Argon2id hashed)           |
| `POST` | `/api/v1/enrollments/:publicId/step/occupation`                                                  | `Bearer` (`enrollment:advance`)  | Select occupation from catalog                   |
| `POST` | `/api/v1/enrollments/:publicId/video-verification/challenges`                                    | `Bearer` (`enrollment:advance`)  | Issue 4-digit liveness code & spoken prompt      |
| `POST` | `/api/v1/enrollments/:publicId/video-verification/upload-intents`                                | `Bearer` (`enrollment:advance`)  | Mint presigned S3 upload policy (`webm` / `mp4`) |
| `POST` | `/api/v1/enrollments/:publicId/video-verification/upload-intents/:uploadIntentPublicId/finalize` | `Bearer` (`enrollment:advance`)  | Probe uploaded video, promote object & complete  |

---

## Documentation

Detailed engineering guides live under [`docs/`](./docs):

- **[Monorepo Architecture](./docs/architecture.md)** — Workspace boundaries, module layout, and runtime contracts
- **[HTTP API Reference](./docs/api.md)** — Request/response schemas, status codes, rate limits, and error codes
- **[OTP & Enrollment Security](./docs/security-otp-enrollment.md)** — Threat model, HMAC digests, Redis Lua atomicity, and session tokens
- **[Video KYC Storage Pipeline](./docs/enrollment-video-storage.md)** — Presigned S3 uploads, `ffprobe` validation, lease recovery, and reconciliation
- **[Docker & Compose Operations](./docs/docker.md)** — Development, production, MockServer, and pgAdmin topologies
- **[Observability & Log Pipeline](./docs/observability/README.md)** — Structured Pino logging, Grafana, Loki, and Alloy setup
- **[UTC DateTime Policy](./docs/utc-datetime.md)** — Timestamp storage rules and IANA timezone boundary helpers
- **[Database Query Conventions](./docs/database-queries.md)** — MikroORM unit-of-work, locking, and migration guidelines

---

## License

Released under the [MIT License](./LICENSE).
