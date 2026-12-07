---
status: accepted
date: 2026-12-07
---

# Email one-time codes instead of SMS

## Context and Problem Statement

Registration and recovery must prove that the user controls an address. Many consumer products use SMS codes. SMS costs money per message, needs a provider account, and is considered a weaker channel because of SIM swapping. NIST classifies SMS (PSTN) as a _restricted_ authenticator.

How do we verify control of an identifier in v0.1?

## Considered Options

- A: 6-digit one-time codes sent by email
- B: SMS one-time codes
- C: Magic links sent by email

## Decision Outcome

Chosen option: "A — email one-time codes".

- **Generation and storage:** codes are generated with `crypto.randomInt`. They are stored as `HMAC-SHA256(secret, flowId + code)` in the flow context, never in plain text, and compared in constant time.
- **Expiry and attempts:** a code is valid for 10 minutes. A step allows 5 attempts, after which the flow fails ([ADR-0003](0003-server-driven-flow-engine.md)).
- **Resend:** at most 3 resends per flow, with a 60-second cooldown. The cooldown end is exposed as `meta.resendAvailableAt` so the client can show a countdown.
- **Delivery:** email goes over SMTP through `nodemailer`. Locally and in CI, [Mailpit](https://mailpit.axllent.org) catches all mail and offers a web UI and a REST API; E2E tests read codes through that API.
- **Enumeration safety:**
  - Registration with an existing address sends a "you already have an account" email instead of a code. The flow responds exactly as usual, and no submitted code will ever match.
  - Recovery for an unknown address sends nothing and responds exactly as usual.
  - Emails are sent off the request path: queued in-process and not awaited. Otherwise the response time would reveal whether an email was sent, and so whether the account exists. Delivery failures are logged with the request id.

### Consequences

- Good, because there is no cost, no provider account and no phone number handling in v0.1.
- Good, because codes work across devices (read the email on the phone, type the code on the laptop), which magic links do not handle well.
- Bad, because email delivery can be slow or end up in spam. The resend action mitigates this.
- Bad, because the live demo (v0.2) needs a safe mail setup: a built-in demo mailbox instead of real delivery.

## Pros and Cons of the Options

### B — SMS

- Good, because it is familiar to users and fast.
- Bad, because of the cost, the provider setup and SIM-swap risk.

### C — Magic links

- Good, because it is one click for the user.
- Bad, because the link opens in whichever browser the mail client chooses. That breaks the browser binding of the flow ([ADR-0007](0007-flow-http-api-and-problem-details.md)) and the cross-device case.
