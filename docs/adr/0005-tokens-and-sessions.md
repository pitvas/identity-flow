---
status: accepted
date: 2026-12-07
---

# Access tokens, refresh token rotation and sessions

## Context and Problem Statement

After a flow completes, the user is signed in. Identity Flow plays the role of an identity provider: other services should be able to verify who the user is without calling it on every request. At the same time the browser client must not be easy to hijack through XSS or CSRF.

What tokens do we issue, where does the client keep them, and how are sessions revoked?

## Decision Drivers

- Tokens can be verified by third parties without a call to the identity service.
- An XSS bug must not be able to exfiltrate a long-lived credential.
- A stolen refresh token must be detectable.
- Logout and password reset must actually end sessions.

## Considered Options

- A: Short-lived JWT access token in memory, plus a rotating opaque refresh token in an httpOnly cookie
- B: Server-side session only (opaque session cookie, no JWT)
- C: JWT access and refresh tokens in `localStorage`

## Decision Outcome

Chosen option: "A".

**Access token**

- JWT signed with **EdDSA (Ed25519)** using the [`jose`](https://github.com/panva/jose) library; `kid` in the header.
- Lifetime 10 minutes. Claims: `iss`, `aud`, `sub` (user id), `sid` (session id), `jti`, `iat`, `exp`.
- Public keys are published as a JWKS at `GET /.well-known/jwks.json` with a `Cache-Control` max-age.
- The private key comes from configuration (PKCS#8 PEM). A script generates a development key pair.
- Key rotation means publishing the old and new keys side by side; that is out of scope for v0.1.

**Refresh token**

- 256 random bits, base64url. Only its SHA-256 hash is stored. A fast hash is fine here because the value has full entropy, unlike a password.
- Sent in a cookie: `HttpOnly; Secure; SameSite=Strict; Path=/api/auth`. `Secure` can be switched off through config for plain-HTTP local runs.
- One session corresponds to one refresh token family: the `sid` claim in access tokens.
- Storage uses two collections:
  - `sessions`: `userId`, `createdAt`, absolute `expiresAt`, `revokedAt`, user agent and IP;
  - `refresh_tokens`: one document per issued token, with a unique `tokenHash`, `sessionId`, `expiresAt` (TTL index) and `rotatedAt`.

  Keeping rotated tokens until they expire is what makes reuse detectable.

- **Rotation:** every `POST /api/auth/refresh` issues a new refresh token and invalidates the previous one.
- **Reuse detection:** presenting a token that was already rotated revokes the whole session and records a security event. A legitimate client never does that, so it signals theft.
- Lifetimes: a refresh token is valid for 14 days; a session lives at most 30 days in total, after which the user signs in again.

**Revocation**

- `POST /api/auth/logout` revokes the current session and clears the cookie.
- Completing password recovery revokes all sessions of the user.
- Access tokens stay valid until they expire (at most 10 minutes). We accept this trade-off instead of keeping a token deny-list.

**Client**

- The access token lives only in a signal in memory, never in Web Storage.
- On start-up the client calls `/api/auth/refresh` silently to restore the session.
- An HTTP interceptor handles `401` with a **single-flight refresh**: concurrent failing requests wait for one refresh. Across tabs, refreshes are serialized with the Web Locks API (`navigator.locks`), so two tabs never send the same refresh token. Without that, the second tab would trigger reuse detection.

**Prerequisites**

- The client and API are served from the **same origin** (dev proxy locally, one container in production). Otherwise `SameSite=Strict` cookies would not be sent.
- Passwords are hashed with **argon2id**; parameters are in the password policy ([ADR-0008](0008-password-policy.md)).

### Consequences

- Good, because the API behaves like a real identity provider: any service can verify tokens offline with the JWKS.
- Good, because XSS can at most use the in-memory access token for its remaining lifetime; it cannot read the refresh token.
- Good, because refresh token theft becomes visible and self-limiting.
- Bad, because the refresh logic (single-flight, cross-tab lock, silent bootstrap) adds client complexity.
- Bad, because there is no immediate revocation of access tokens.
- Bad, because EdDSA is not supported by some older JWT libraries. If OIDC conformance is needed later, an RS256 key can be added to the same JWKS.

### Confirmation

- Integration tests cover rotation, reuse detection (the family is revoked), logout and revocation after password reset.
- The client is unit-tested for single-flight refresh: N concurrent 401s lead to exactly one refresh call.

## Pros and Cons of the Options

### B — Server-side session only

- Good, because it is simpler, and for a same-origin SPA it is arguably at least as secure.
- Bad, because other services cannot verify identity without calling the API. That does not fit a product whose purpose is to be an identity provider.

### C — Tokens in localStorage

- Good, because it is the simplest client code.
- Bad, because any XSS can steal long-lived credentials. Rejected.
