---
status: accepted
date: 2026-12-07
---

# Flow HTTP API, browser binding and Problem Details errors

## Context and Problem Statement

The flow engine ([ADR-0003](0003-server-driven-flow-engine.md)) needs an HTTP protocol that lets the client start a flow, resume it after a reload and submit steps. The protocol must also resist flow hijacking and CSRF, and report errors in a predictable format.

## Decision Drivers

- A flow survives a page reload and works with the browser's back button.
- A leaked flow id (logs, `Referer` header, a screenshot) is not enough to continue someone else's flow.
- HTTP semantics are used as intended: status codes, not a success flag inside the body.
- Errors are machine-readable, with field-level details for forms.

## Considered Options

- Errors: RFC 9457 Problem Details vs. a custom envelope such as `{ success, error, response }`
- Flow id transport: URL query parameter vs. cookie vs. client memory only

## Decision Outcome

**Endpoints**

| Method & path                           | Purpose                           | Success            |
| --------------------------------------- | --------------------------------- | ------------------ |
| `POST /api/flows` `{ type }`            | Start a flow                      | `201` + `FlowView` |
| `GET /api/flows/:flowId`                | Resume / read current state       | `200` + `FlowView` |
| `POST /api/flows/:flowId/steps/:stepId` | Submit or act on the current step | `200` + `FlowView` |

The step submission body is a discriminated union:

```json
{ "action": "submit", "input": { "code": "123456" } }
{ "action": "resend" }
```

`FlowView` (shape defined in `libs/contracts`):

```json
{
  "id": "q3H…",
  "type": "registration",
  "state": "active",
  "expiresAt": "2026-12-07T12:15:00Z",
  "step": { "id": "email-code", "kind": "otp", "fields": [], "meta": {} }
}
```

When `state` is `completed`, the view has a `result` instead of a `step`: `{ "kind": "authenticated", "accessToken": "…", "expiresIn": 600 }` or `{ "kind": "password-changed" }`.

**Flow id and browser binding**

- The client keeps the flow id in the URL (`/register?flow=q3H…`), so reload and back navigation resume the flow.
- When a browser first starts a flow, the API sets an httpOnly `flow_binding` cookie holding a random secret. Every flow stores the hash of that secret.
- A request whose cookie does not match gets `404 flow-not-found`: we do not reveal that the flow exists.

**CSRF**

- The client and API share an origin, cookies are `SameSite=Strict`, and CORS is disabled.
- State-changing endpoints accept only `application/json`, which a cross-site form cannot send without a preflight.

**Errors**

All errors use **RFC 9457 Problem Details** (`application/problem+json`):

```json
{
  "type": "https://github.com/pitvas/identity-flow/blob/main/docs/problems.md#invalid-code",
  "title": "Invalid code",
  "status": 422,
  "detail": "The code is incorrect.",
  "attemptsLeft": 3
}
```

`validation-error` adds `errors: [{ "field": "email", "code": "invalid_format", "message": "…" }]`.

The `type` URIs resolve to [docs/problems.md](../problems.md), the catalogue of problem types:

| Type                     | Status | When                                                             |
| ------------------------ | ------ | ---------------------------------------------------------------- |
| `validation-error`       | 422    | Input does not match the step schema                             |
| `invalid-code`           | 422    | Wrong one-time code (attempts left included)                     |
| `invalid-credentials`    | 422    | Wrong email or password, one generic message                     |
| `password-rejected`      | 422    | Password violates policy or is known to be breached              |
| `wrong-step`             | 409    | Submission targets a step that is not current                    |
| `flow-not-found`         | 404    | Unknown id, or browser binding mismatch                          |
| `flow-expired`           | 410    | Flow past `expiresAt`                                            |
| `flow-completed`         | 409    | Flow already completed                                           |
| `flow-failed`            | 409    | Attempts exhausted; start a new flow                             |
| `flow-conflict`          | 409    | A concurrent request changed the flow first; re-read it          |
| `resend-cooldown`        | 429    | Code resent too early (`retryAfter` included)                    |
| `rate-limited`           | 429    | Throttling (`Retry-After` header)                                |
| `unauthorized`           | 401    | Missing or invalid access token                                  |
| `unsupported-media-type` | 415    | State-changing request without `application/json`                |
| `internal-error`         | 500    | Unexpected error; details only in the logs, under the request id |

**Documentation:** OpenAPI is generated and served by Swagger UI at `/api/docs` (disabled in production builds).

### Consequences

- Good, because flows are resumable and shareable within one browser, and useless to anyone else.
- Good, because the client handles errors in one place through the problem `type`.
- Good, because the error catalogue is documented and linked from every error.
- Bad, because the `flow_binding` cookie means flows cannot be continued on another device. Moving to another device is not a supported use case.

### Confirmation

Integration tests assert the status code and problem `type` for every row of the catalogue.
