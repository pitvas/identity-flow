---
status: accepted
date: 2026-12-07
---

# Password policy based on NIST SP 800-63B-4

## Context and Problem Statement

Traditional password rules (8–16 characters, mandatory upper case, digit and special character) are still common, but current guidance considers them counter-productive. Composition rules push users towards predictable patterns such as `Password1!`, and a low maximum length blocks passphrases.

What do we require from passwords, and how do we store them?

## Decision Drivers

- Follow the current NIST guidance: [SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/), final, July 2025.
- Block passwords known to be compromised, without sending passwords to third parties.
- Store passwords with a modern memory-hard hash.

## Considered Options

- A: Length-based policy with a breached-password check (NIST SP 800-63B-4)
- B: Classic composition rules (character classes, short maximum length)

## Decision Outcome

Chosen option: "A".

| Rule                   | Value                                                                                                      | Why                                                                                                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Minimum length         | **15** characters                                                                                          | NIST requires 15 when a password is the only authentication factor, which is the case in v0.1. When MFA is enforced (v0.2+), NIST allows lowering this to 8; we will revisit then. |
| Maximum length         | 128 characters                                                                                             | NIST: verifiers should allow at least 64. The cap also bounds hashing cost.                                                                                                        |
| Composition rules      | **none**                                                                                                   | NIST: verifiers shall not impose composition rules.                                                                                                                                |
| Context-specific words | password must not contain the email local part or the first or last name (case-insensitive)                | Blocklist of easily guessed values                                                                                                                                                 |
| Breached passwords     | rejected if found in [Have I Been Pwned Pwned Passwords](https://haveibeenpwned.com/API/v3#PwnedPasswords) | Blocklist of compromised values                                                                                                                                                    |
| Periodic expiry        | none                                                                                                       | NIST: no forced periodic changes                                                                                                                                                   |
| Characters             | any Unicode, NFKC-normalized before hashing                                                                | NIST recommends accepting Unicode and normalizing it                                                                                                                               |

**Breached-password check**

- Uses the _k-anonymity_ range API: only the first 5 hex characters of the password's SHA-1 hash are sent, and the full hash suffix is matched locally.
- The request has a short timeout. If the service is unavailable the check is skipped and a warning is logged, so registration is never blocked by a third party.
- The check can be disabled through configuration (tests, offline development).

**Storage**

- argon2id, using the parameters recommended by the OWASP Password Storage Cheat Sheet: m=19 MiB, t=2, p=1.
- Hashes are stored in PHC string format, so the parameters can be raised later and old hashes upgraded transparently at sign-in.

The policy rules are defined as Zod refinements in `libs/contracts`, so the client shows the same rules ([ADR-0006](0006-zod-contracts.md)). The breached-password check is server-only.

### Consequences

- Good, because users can use passphrases, and common or breached passwords are rejected.
- Good, because the policy matches a citable standard, which makes it easy to defend.
- Bad, because 15 characters feels long to some users. Passphrase hints in the UI soften this.
- Bad, because a runtime dependency on an external service is involved. It fails open, which is a deliberate trade-off.

### Confirmation

Unit tests cover each rule. An integration test covers the breached-password path with a stubbed HTTP response.
