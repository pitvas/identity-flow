# Identity Flow

> A server-driven identity platform: multi-step sign-up, sign-in and account recovery journeys orchestrated by a NestJS flow engine and rendered dynamically by an Angular client.

[![ci](https://github.com/pitvas/identity-flow/actions/workflows/ci.yml/badge.svg)](https://github.com/pitvas/identity-flow/actions/workflows/ci.yml)
[![e2e](https://github.com/pitvas/identity-flow/actions/workflows/e2e.yml/badge.svg)](https://github.com/pitvas/identity-flow/actions/workflows/e2e.yml)
![Status](https://img.shields.io/badge/status-v0.1%20in%20progress-orange)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> [!WARNING]
> This is an educational project. It follows current security guidance (OWASP, NIST SP 800-63B-4), but it has **not** been security-audited. Do not use it to protect real accounts.

## Why server-driven flows?

Identity journeys change more often than the apps that display them: a new version of the terms of service, an extra verification step, MFA rolled out to some users. If every client hard-codes the sequence of screens, each such change needs a coordinated release of every client.

In Identity Flow the **server decides what happens next**. A client starts a flow (`registration`, `login`, `recovery`), and on every answer the server returns either the next step to render or the final result. Steps can be skipped, reordered or added on the server alone:

- the client renders well-known steps (one-time code input, consent document) with dedicated components;
- any other step is rendered by a generic form renderer from the field descriptors the server sends.

The approach is inspired by public designs such as [Ory Kratos self-service flows](https://www.ory.sh/docs/kratos/self-service), Okta Identity Engine and Keycloak authentication flows.

## How a flow works

```mermaid
sequenceDiagram
    autonumber
    participant W as Angular client
    participant A as NestJS API
    participant M as MongoDB
    participant E as Mail (SMTP)

    W->>A: POST /api/flows { type: "registration" }
    A->>M: create flow (expires in 15 min)
    A-->>W: { flowId, step: email }
    W->>A: POST /api/flows/{id}/steps/email { email }
    A->>E: send one-time code
    A-->>W: { step: email-code }
    W->>A: POST /api/flows/{id}/steps/email-code { code }
    A-->>W: { step: account }
    W->>A: POST /api/flows/{id}/steps/account { password, name }
    A-->>W: { step: terms }
    W->>A: POST /api/flows/{id}/steps/terms { accepted: true }
    A->>M: create user + consent + session (transaction)
    A-->>W: { completed, accessToken } + refresh cookie
```

## Roadmap

### v0.1 — core (in progress)

- [ ] Registration: email → email code → password & name → terms consent → signed in
- [ ] Sign-in with a conditional re-consent step when the terms change
- [ ] Password recovery via email code, revoking all sessions
- [ ] Short-lived EdDSA access tokens with a JWKS endpoint; rotating refresh tokens with reuse detection
- [ ] Profile page
- [ ] Abuse protection: per-step attempt limits, rate limiting, enumeration-safe responses
- [ ] One-command local run with Docker Compose

### v0.2

- [ ] TOTP MFA: enrollment, recovery codes, conditional step at sign-in
- [ ] Account deletion with step-up re-authentication
- [ ] Security audit log and active sessions with revoke
- [ ] Live demo with a built-in demo mailbox

### v0.3+

- [ ] Admin console with RBAC, user search, lock/unlock
- [ ] Internationalization (en, pl)
- [ ] Passkeys (WebAuthn)
- [ ] Multi-tenant / white-label flows and theming
- [ ] Sign in with Google (OIDC)

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        WEB["web<br/>Angular 22"]
    end
    subgraph Server
        API["api<br/>NestJS 12"]
        ENGINE["flow-engine<br/>pure TypeScript"]
    end
    DB[("MongoDB 8<br/>replica set")]
    MAIL["SMTP<br/>(Mailpit in dev)"]

    WEB -- "REST + JSON<br/>same origin" --> API
    API --> ENGINE
    API --> DB
    API --> MAIL
```

The repository is an [Nx](https://nx.dev) monorepo:

```text
apps/
  web/          Angular client: flow store, step renderer, session handling
  api/          NestJS API: flows, users, tokens, consent, mail
  web-e2e/      Playwright end-to-end tests
libs/
  contracts/    Zod schemas and types shared by web and api
  flow-engine/  Framework-free flow state machine (no NestJS/Mongoose imports)
docs/
  adr/          Architecture decision records
```

## Tech stack

| Area      | Choice                                                                                 |
| --------- | -------------------------------------------------------------------------------------- |
| Frontend  | Angular 22 (zoneless, standalone), Angular Material 3, NgRx Signal Store, Signal Forms |
| Backend   | NestJS 12, Mongoose 9, `jose` (EdDSA JWT + JWKS), argon2id                             |
| Database  | MongoDB 8 (single-node replica set, for transactions)                                  |
| Contracts | Zod 4, shared through `libs/contracts`                                                 |
| Tooling   | Nx 24, TypeScript strict, ESLint, Prettier                                             |
| Testing   | Vitest, Testcontainers (MongoDB), Testing Library, Playwright                          |
| CI        | GitHub Actions, CodeQL, Dependabot                                                     |

## Getting started

Prerequisites: Node.js 26 and Docker.

**Run the production image** (the same image CI tests):

```bash
docker compose --profile app up --build   # app at http://localhost:3000, mail UI at http://localhost:8025
```

Set `APP_PORT=3300` (or another port) if 3000 is taken. Check that the API and MongoDB are up:

```bash
curl http://localhost:3000/api/health   # {"status":"ok",...} with mongodb "up"
```

**Develop locally:**

```bash
npm ci
cp .env.example .env
docker compose up -d   # MongoDB (replica set) + Mailpit
npx nx serve web       # starts the API too; app at http://localhost:4200
```

**Useful commands:**

| Command                   | What it does                                            |
| ------------------------- | ------------------------------------------------------- |
| `npm run verify`          | lint, typecheck, unit tests and build for every project |
| `npx nx affected -t test` | test only what your change affects                      |
| `npm run e2e`             | Playwright end-to-end tests                             |
| `npx nx graph`            | interactive project graph                               |

## Operations

- **Configuration.** Every environment variable is documented in [`.env.example`](.env.example) and validated at startup. An invalid value stops the API with exit code 1 and a list of the variables to fix; values are never printed.
- **Health check.** `GET /api/health` returns `200` when MongoDB is reachable and `503` when it is not.
- **Logs.** Every request handled by the API (`/api/*` and `/.well-known/*`) writes one JSON line with the request id, method, path, status and duration. Headers, bodies and query strings are never logged. The request id is taken from an incoming `x-request-id` header (up to 128 letters, digits, `_`, `.` or `-`) or generated, and is returned in the `x-request-id` response header. Static files and the client's `index.html` are not logged.
- **Security headers.** Every response carries the `helmet` defaults, including a Content-Security-Policy with `upgrade-insecure-requests`. Open the production image at `http://localhost` or behind HTTPS: over plain HTTP from another address, such as `http://192.168.1.10:3000`, the browser loads the scripts and styles over HTTPS and the page stays blank.
- **Shutdown.** On `SIGTERM`, for example from `docker compose stop`, the API stops accepting connections, finishes the requests in progress, closes the MongoDB connection and exits with code 0.

## Architecture decisions

Every significant decision is recorded as an ADR in [`docs/adr`](docs/adr/README.md), with the context, the options that were considered and the trade-offs. Domain terms are defined in the [glossary](docs/glossary.md).

## How this project was built

I use this repository to show how I design and build software, so here is exactly how it was made:

- The design was worked out in a structured Q&A with [Claude Code](https://claude.com/claude-code), Anthropic's coding agent, and recorded as ADRs that I reviewed and own.
- The workspace scaffold, the CI configuration and the issue drafts were generated with Claude Code and reviewed by me. Those commits carry a `Co-Authored-By: Claude` trailer.
- The domain code (flow engine, authentication, token handling, Angular UI) and its tests are written by me. Claude Code reviews my pull requests, the way a senior colleague would.

## License

[MIT](LICENSE)
