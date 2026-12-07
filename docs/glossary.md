# Glossary

Terms used in code, issues and ADRs. If a term in the code disagrees with this page, one of them is wrong — fix it.

## Flows

**Flow type**
: A named identity journey with a fixed definition: `registration`, `login`, `recovery`. Later: `mfa-enrollment`, `account-deletion`.

**Flow definition**
: Declarative description of a flow type: entry step, steps, how long an instance lives. Lives in code, one file per flow type.

**Flow (flow instance)**
: One user's run through a flow type. Persisted in the `flows` collection, identified by a random 128-bit `flowId`, expires after a fixed time.

**Flow context**
: Data a flow accumulates while it runs (normalized email, user id, hashed one-time code, attempt counters). Server-side only, never sent to the client.

**Step**
: One unit of interaction inside a flow, identified by a step id that is unique within its flow (`email`, `email-code`, `account`, `terms`, `credentials`, `new-password`).

**Conditional step**
: A step that is only entered when a pure predicate over the flow context is true, e.g. `terms` at sign-in only if the user has not accepted the current terms version.

**Step handler**
: Server code that processes the input of one step and returns an outcome. Handlers may perform I/O (send email, read users); the engine core does not.

**Outcome**
: What a step handler returns: `advance` (go to the next applicable step), `reject` (input refused, counts as a failed attempt) or `fail` (flow cannot continue). Schema and policy validation errors are not outcomes: they are returned before the engine runs and consume no attempt.

**Completion handler**
: Server code that runs once per flow, when no applicable step remains. It performs the final effect (create the user, issue tokens, change the password) and returns the flow result.

**Flow result**
: What a completed flow returns to the client: `authenticated` (with an access token) or `password-changed`.

**Flow state**
: `active`, `completed` or `failed`. An expired flow is treated as gone (HTTP 410), whatever its stored state.

**Step descriptor**
: What the client receives about the current step: `id`, `kind`, `fields[]`, optional `meta` and `actions`. It is the contract between the server and the step renderer.

**Step kind**
: A rendering hint in the step descriptor. `form` is rendered by the generic renderer; special kinds (`otp`, `consent`) have dedicated components.

**Field descriptor**
: Description of one input in a step descriptor: `name`, `type`, `label`, `required`, `autocomplete` and validation `constraints` derived from the step's Zod input schema.

**Browser binding**
: An httpOnly cookie whose hash is stored on every flow the browser starts. A flow can only be continued by the browser that started it.

## Authentication

**Session**
: One signed-in browser. Represented by a refresh token family; the session id (`sid`) is also a claim in access tokens.

**Access token**
: Short-lived (10 minutes) EdDSA-signed JWT. Kept in memory by the client, sent as `Authorization: Bearer`.

**JWKS**
: JSON Web Key Set published at `/.well-known/jwks.json`. Lets other services verify access tokens without calling the API.

**Refresh token**
: Long random opaque string in an httpOnly cookie, stored only as a hash. Exchanged for a new access token.

**Rotation**
: Every successful refresh replaces the refresh token with a new one in the same family.

**Reuse detection**
: Presenting an already-rotated refresh token is treated as theft: the whole family (session) is revoked.

**One-time code (OTP)**
: 6-digit code sent by email to prove control of an address. Stored as an HMAC, valid for 10 minutes.

## Consent

**Consent document**
: A versioned legal text (for now only `terms`). Exactly one version per type is current.

**User consent**
: Record that a user accepted a specific version of a consent document, with time, IP address and user agent.

## API

**Problem**
: Error response in the RFC 9457 Problem Details format (`application/problem+json`). Each problem `type` is listed in [problems.md](problems.md).
