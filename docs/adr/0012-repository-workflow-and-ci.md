---
status: accepted
date: 2026-12-07
---

# Repository workflow, CI and releases

## Context and Problem Statement

The repository is public, and its history is part of what it demonstrates. How do changes get into `main`, what must pass before they do, and how are releases cut?

## Decision Outcome

**Branching and commits**

- `main` is protected. Changes arrive through pull requests only, and the CI checks are required.
- One branch per issue, named `<type>/<issue>-<slug>` (e.g. `feat/8-registration-flow`).
- [Conventional Commits](https://www.conventionalcommits.org/), enforced locally by `commitlint` through a `husky` `commit-msg` hook.
- `lint-staged` runs Prettier and ESLint on staged files before each commit.

**Pull requests**

- Each PR references its issue (`Closes #8`), describes what changed and how it was verified, and includes screenshots for UI changes.
- The PR template asks whether an ADR is needed.
- PRs are reviewed before merging and **squash-merged**, so `main` has one commit per change while the PR keeps the detailed history.
- Commits produced with AI assistance carry a `Co-Authored-By` trailer (see _How this project was built_ in the README).

**CI (GitHub Actions)**

| Workflow | Trigger                      | Steps                                                                                                                       |
| -------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `ci`     | pull request, push to `main` | `npm ci` → `nx affected -t lint typecheck test build` (integration tests use Testcontainers)                                |
| `e2e`    | pull request, push to `main` | build the production image → `docker compose` (app + MongoDB + Mailpit) → Playwright; the report is uploaded as an artifact |
| `codeql` | pull request, weekly         | GitHub CodeQL analysis for JavaScript/TypeScript                                                                            |

Dependabot opens grouped weekly updates for npm packages and GitHub Actions. Nx Cloud remote caching is not used at this size.

**Releases**

- Releases follow the roadmap milestones (`v0.1`, `v0.2`, …).
- A release is an annotated git tag `vX.Y.Z` plus a GitHub Release whose notes are grouped by Conventional Commit type.
- Definition of done for v0.1:
  - all v0.1 issues are closed and CI is green;
  - the README has an architecture diagram, a GIF of the main flows, and a working one-command start;
  - the ADRs are up to date.

**Running the app**

- `docker compose up` builds a single production image: NestJS serves the built Angular app, which keeps one origin ([ADR-0005](0005-tokens-and-sessions.md)). Compose starts it with MongoDB and Mailpit.
- A public live demo is deferred to v0.2. It needs a demo mode that shows emails in a built-in mailbox instead of sending them, so the demo cannot be abused to send spam.

### Consequences

- Good, because the history is readable, each change is traceable to an issue and a review, and CI protects `main`.
- Bad, because there is more ceremony than a solo project strictly needs. That ceremony is deliberate, since it shows how I work in a team.
