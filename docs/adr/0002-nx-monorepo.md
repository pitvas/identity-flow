---
status: accepted
date: 2026-12-07
---

# Nx monorepo with enforced module boundaries

## Context and Problem Statement

The Angular client and the NestJS API share a contract: flow and step descriptors, step input schemas, error formats. A change to a step usually touches both sides. How do we organize the code so that both sides change atomically, the shared code cannot quietly start depending on an application, and CI stays fast?

## Decision Drivers

- One pull request should be able to change the API, the client and the contract together.
- Dependency direction must be enforced by tooling, not by convention.
- The flow engine core must stay free of framework imports (see [ADR-0003](0003-server-driven-flow-engine.md)).
- CI should only build and test what a change affects.

## Considered Options

- Nx monorepo
- npm workspaces with Angular CLI and Nest CLI
- Separate repositories for client and API

## Decision Outcome

Chosen option: "Nx monorepo" (Nx 24, npm as package manager), because it has first-class generators for both Angular and NestJS, a project graph for `affected` runs in CI, and a lint rule that enforces module boundaries.

Projects and tags:

| Project            | Tags                             | May depend on               |
| ------------------ | -------------------------------- | --------------------------- |
| `apps/web`         | `scope:web`, `type:app`          | `scope:web`, `scope:shared` |
| `apps/api`         | `scope:api`, `type:app`          | `scope:api`, `scope:shared` |
| `apps/web-e2e`     | `scope:web`, `type:e2e`          | — (black-box tests)         |
| `libs/contracts`   | `scope:shared`, `type:contracts` | `scope:shared`              |
| `libs/flow-engine` | `scope:api`, `type:domain`       | `scope:shared`              |

`type:domain` and `type:contracts` projects are banned from importing `@nestjs/*`, `mongoose`, `@angular/*` and `rxjs` (`bannedExternalImports`).

**Workspace layout.** New Nx 24 workspaces default to a "TypeScript solution" layout: npm workspaces plus TypeScript project references. Angular does not support TypeScript project references ([angular/angular#37276](https://github.com/angular/angular/issues/37276)), and `@nx/angular` refuses to initialize in that layout. We therefore use the _integrated_ layout: one root `package.json`, with libraries resolved through `paths` in `tsconfig.base.json` and consumed from source.

### Consequences

- Good, because contract changes are type-checked on both sides in the same pull request.
- Good, because a wrong-direction import fails lint instead of slipping through review.
- Good, because `nx affected` keeps CI time proportional to the change.
- Bad, because Nx adds its own concepts (project graph, executors, generators) that contributors have to learn.
- Bad, because Nx major upgrades occasionally need migration work (`nx migrate`).

### Confirmation

`@nx/enforce-module-boundaries` runs in `nx lint` for every project and in CI.

## Pros and Cons of the Options

### npm workspaces with Angular CLI and Nest CLI

- Good, because there is less tooling to learn.
- Bad, because boundaries, affected detection and build caching would all be hand-made glue.

### Separate repositories

- Good, because each side can be deployed and versioned on its own.
- Bad, because the shared contract would have to be published as a package, and every contract change would need several coordinated pull requests.
