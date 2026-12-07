---
status: accepted
date: 2026-12-07
---

# Record architecture decisions

## Context and Problem Statement

Code shows _what_ the system does, not _why_ it was built that way or which alternatives were rejected. Reviewers and future contributors (including me, months later) need that reasoning in a place that is versioned with the code.

## Considered Options

- Architecture Decision Records in the repository
- A wiki or external document
- Comments in code and pull request descriptions only

## Decision Outcome

Chosen option: "Architecture Decision Records in the repository", in the [MADR 4](https://adr.github.io/madr/) format, stored in `docs/adr/` and numbered sequentially. The reasoning is then reviewed in the same pull request as the code it explains.

### Consequences

- Good, because every significant decision has a short, discoverable record of its context and trade-offs.
- Good, because changing a decision is explicit: a new ADR supersedes the old one, and the history stays intact.
- Bad, because ADRs must be written and kept up to date. They are part of the definition of done for any change that alters a recorded decision.

### Confirmation

The pull request template asks whether the change needs a new or superseding ADR.
