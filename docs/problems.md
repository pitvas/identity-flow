# Problem types

Every API error is an [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) Problem Details object (`application/problem+json`). Its `type` is a link to one of the sections below. See [ADR-0007](adr/0007-flow-http-api-and-problem-details.md) for the design.

> Draft: each section is completed with an example payload when the endpoint that returns it is implemented.

## validation-error

**422** — the input does not match the schema of the endpoint or step. The `errors[]` array lists `{ field, code, message }`. It consumes no attempt.

## invalid-code

**422** — wrong or expired one-time code. Includes `attemptsLeft`.

## invalid-credentials

**422** — the email and password do not match. The message is the same whether or not the account exists. Includes `attemptsLeft`.

## password-rejected

**422** — the password violates the [password policy](adr/0008-password-policy.md) or appears in a known data breach. It consumes no attempt.

## wrong-step

**409** — the submission targets a step that is not the current step of the flow.

## flow-not-found

**404** — unknown flow id, or the flow belongs to another browser.

## flow-expired

**410** — the flow passed its expiry time. Start a new flow.

## flow-completed

**409** — the flow is already completed.

## flow-failed

**409** — the flow can no longer continue, for example because its attempts are exhausted. Start a new flow.

## flow-conflict

**409** — a concurrent request changed the flow first. Read the flow again.

## resend-cooldown

**429** — a new code was requested too early. Includes `retryAfter` (seconds).

## rate-limited

**429** — too many requests. The `Retry-After` header says when to try again.

## unauthorized

**401** — missing, invalid or expired access or refresh token.

## unsupported-media-type

**415** — a state-changing request was sent without `Content-Type: application/json`.

## internal-error

**500** — unexpected error. The response contains no details. Use the `x-request-id` response header to find the log entry.
