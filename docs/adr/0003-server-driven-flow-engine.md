---
status: accepted
date: 2026-12-07
---

# Server-driven flow engine with a pure core

## Context and Problem Statement

Registration, sign-in and recovery are multi-step journeys. They branch on facts only the server knows (has the user accepted the current terms? will MFA be enabled?), they must survive a page reload, they need per-step attempt limits, and they must expire. They also change often: a new consent document or an extra verification step should not need a coordinated release of every client.

Who owns the sequence of steps, and how is it modelled?

## Decision Drivers

- The server can add, skip or reorder steps without a client release.
- The transition logic can be unit-tested without a database, HTTP or a DI container.
- Adding a flow type means writing a definition, not changing the engine.
- Concurrent or replayed submissions cannot corrupt a flow.
- A design I can explain fully in an interview, with no library magic in the critical path.

## Considered Options

1. Fixed endpoints per action (`/register`, `/verify-email`, `/login`, …), sequenced by the client
2. Server-driven flows: declarative definitions in code, a pure transition core, persisted flow instances
3. XState v5 statecharts executed on the server
4. Flow definitions stored in the database and edited in an admin UI

## Decision Outcome

Chosen option: "2 — server-driven flows with a pure core", following the _functional core, imperative shell_ pattern.

### Shape of the solution

**Flow definitions** live in code, one file per flow type. A definition lists the steps in order. Each step has an id, a `kind` (rendering hint, see [ADR-0004](0004-step-descriptors-and-hybrid-rendering.md)), an input schema, `maxAttempts`, and an optional `when(context)` predicate for conditional steps.

**The engine core** (`libs/flow-engine`) is plain TypeScript with no I/O and no framework imports. It takes the current flow state, the definition and an outcome, and returns the next state. It is responsible for:

- checking that a submission targets the current step of an active, unexpired flow;
- counting attempts and failing the flow when a step's `maxAttempts` is exhausted;
- applying a step outcome (`advance`, `reject`, `fail`) and merging the context patch;
- resolving the next applicable step by skipping steps whose `when` predicate is false. When no applicable step remains, the flow is _awaiting completion_;
- marking the flow completed with its result;
- producing the client-facing view (current step descriptor or result) without leaking the context.

**Handlers** (`apps/api`) form the imperative shell. They are NestJS providers that may perform I/O (send an email, look up a user, hash a password). They never mutate flow state directly.

- _Step handlers_ validate the input of one step and return a step outcome.
- A _completion handler_ per flow type runs when no applicable step remains. It performs the final effect (create the user, issue tokens, change the password) and returns the flow result.

This keeps step handlers unaware of whether they are the last step. For example, the sign-in `credentials` step does not need to know whether a conditional `terms` step will follow.

Input that fails schema or policy validation is rejected before the engine is called. It does not change the flow and does not consume an attempt. Only `reject` outcomes, such as a wrong code or wrong password, count as failed attempts.

An illustrative sketch of the core API (names are finalized in the implementation issue):

```ts
type StepOutcome =
  | { type: 'advance'; contextPatch?: Partial<Ctx> }
  | { type: 'reject'; problem: StepProblem }      // counts as a failed attempt
  | { type: 'fail'; reason: FailReason };

startFlow(definition, { id, now }): FlowState
assertCanSubmit(state, stepId, now): Result<void, FlowError>
applyOutcome(definition, state, outcome, now): FlowState // next applicable step, or awaiting completion
completeFlow(state, result, now): FlowState
toView(definition, state): FlowView
```

**Persistence:** flow instances are stored in the `flows` collection.

- `expiresAt` has a TTL index, so MongoDB removes expired flows in the background. Expiry is also checked on every read, because the TTL monitor only runs about once a minute.
- A numeric `version` field gives optimistic concurrency: two parallel submissions of the same step cannot both succeed.
- Flow ids are random 128-bit values encoded as base64url, not ObjectIds, because ObjectIds are partly predictable.

```mermaid
stateDiagram-v2
    [*] --> active: startFlow
    active --> active: advance / reject (attempts left)
    active --> completed: no applicable step left → completion handler
    active --> failed: fail / attempts exhausted
    active --> [*]: expiresAt reached (TTL)
    completed --> [*]
    failed --> [*]
```

Flow types in v0.1: `registration`, `login`, `recovery`. Their step sequences are specified in the implementation issues.

### Consequences

- Good, because all branching rules live in pure functions that are tested in milliseconds.
- Good, because a new flow type is one definition file plus its step handlers. The recovery flow is the proof: it reuses the `email` and `email-code` steps of registration.
- Good, because the server can introduce conditional steps (re-consent today, MFA in v0.2) without client changes.
- Bad, because we maintain our own small state machine instead of using a library, with no free visualizer. Mermaid diagrams in the docs make up for that.
- Bad, because the API is less self-explanatory than fixed endpoints: clients have to understand the flow protocol ([ADR-0007](0007-flow-http-api-and-problem-details.md)).

### Confirmation

- `libs/flow-engine` is tagged `type:domain`, so lint rejects imports of NestJS, Mongoose, Angular or RxJS ([ADR-0002](0002-nx-monorepo.md)).
- Coverage threshold of at least 90% for `libs/flow-engine` ([ADR-0011](0011-testing-strategy.md)).

## Pros and Cons of the Options

### 1 — Fixed endpoints sequenced by the client

- Good, because it is the simplest and most familiar design.
- Bad, because every change to a journey needs a client release, and every client re-implements the sequencing and its edge cases.

### 3 — XState v5 on the server

- Good, because it is a well-known statechart library with tooling and visualization.
- Bad, because it adds a large dependency and a new mental model for what are essentially linear flows with optional steps, and hides the logic that this project is meant to demonstrate.

### 4 — Definitions in the database

- Good, because flows could be changed without any deployment.
- Bad, because it needs an admin UI, a definition schema, versioning of definitions and validation of handler wiring. That is far beyond v0.1. It can be revisited together with multi-tenancy (v0.3+).

## More Information

Prior art: [Ory Kratos self-service flows](https://www.ory.sh/docs/kratos/self-service), Okta Identity Engine (remediation steps), Keycloak authentication flows.
