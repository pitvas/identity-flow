---
status: accepted
date: 2026-12-07
---

# Testing strategy

## Context and Problem Statement

An identity system is mostly edge cases: expired flows, wrong codes, reused tokens, concurrent submissions. Which kinds of tests do we write, with which tools, and where is the bar?

## Decision Drivers

- The flow engine and token logic are proven by fast tests that pin down every edge case.
- Persistence behaviour (TTL, unique indexes, transactions, optimistic concurrency) is tested against a real MongoDB, not a mock.
- The main user journeys are tested end-to-end, including real email delivery.
- One test runner across the workspace.

## Decision Outcome

| Layer             | Tool                                                                      | What                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Unit — engine     | Vitest                                                                    | `libs/flow-engine`: transitions, attempts, conditional steps, expiry. Pure functions, no mocks needed.                                  |
| Unit — API        | Vitest                                                                    | Step handlers with fake ports, password policy, OTP service, token service                                                              |
| Integration — API | Vitest + Supertest + [Testcontainers](https://testcontainers.com) MongoDB | HTTP-level flow scenarios against a real single-node replica set: problem types, rotation and reuse detection, concurrency              |
| Unit — web        | Vitest (Angular's default runner)                                         | `FlowStore`, `SessionStore`, single-flight refresh, constraint-to-validator mapping                                                     |
| Component — web   | `@testing-library/angular`                                                | Step components and `StepHost`, tested from the user's point of view (roles, labels)                                                    |
| End-to-end        | Playwright                                                                | Every v0.1 flow (happy path plus key failures: wrong code, attempts exhausted, expired flow), with codes read from the Mailpit REST API |

**Coverage:** at least 90% lines and branches for `libs/flow-engine`, enforced in CI. Other projects have no global percentage target; reviewers check that every acceptance criterion has a test.

**Conventions**

- Tests describe behaviour (`it('fails the flow after the 5th wrong code')`), not implementation.
- Every bug fix starts with a failing test.
- No test depends on another test's data. Integration tests use a fresh database per test file.

### Consequences

- Good, because the riskiest logic is the most cheaply and thoroughly tested.
- Good, because Testcontainers runs the same MongoDB version as production, including transactions and TTL indexes.
- Bad, because integration and E2E tests need Docker, both locally and in CI. GitHub-hosted Ubuntu runners provide it.
- Good, because one runner and one major version (Vitest 5) cover the whole workspace. Angular's `@angular/build:unit-test` supports Vitest 5 since 22.3. NestJS 12 is ESM-only, which makes Vitest a more natural fit than Jest. Vite 8 emits decorator metadata, so Nest dependency injection works in tests without SWC. This was verified in the scaffold.

## Pros and Cons of the Options

### mongodb-memory-server instead of Testcontainers

- Good, because it is faster to start and needs no Docker.
- Bad, because it downloads and runs a MongoDB binary that differs from the production image setup. Rejected in favour of production parity.
