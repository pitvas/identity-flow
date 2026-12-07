---
status: accepted
date: 2026-12-07
---

# Zod schemas as the single source of truth for contracts

## Context and Problem Statement

The same rules appear in three places: the API validates step input, the server describes fields to the client ([ADR-0004](0004-step-descriptors-and-hybrid-rendering.md)), and the client validates forms for UX. If each place encodes the rules separately, they drift: the client accepts a password the server rejects, or the docs promise a field that no longer exists.

Where are request/response shapes and validation rules defined, and how does each side consume them?

## Decision Drivers

- One definition per rule, consumed by the API, the step descriptors and the client.
- Types are inferred from the definitions, not written twice.
- The shared library stays framework-agnostic.
- The setup works with NestJS 12 and Angular 22 today.

## Considered Options

- A: Zod 4 schemas in `libs/contracts`, with a small in-house NestJS integration
- B: Zod 4 schemas with the `nestjs-zod` library
- C: `class-validator` DTOs with `@nestjs/swagger`, and an Angular client generated from OpenAPI
- D: Shared TypeScript interfaces plus `class-validator` on the server

## Decision Outcome

Chosen option: "A".

- `libs/contracts` exports Zod schemas and inferred types:
  - flow API (`FlowView`, `StepDescriptor`, `FieldDescriptor`, flow results);
  - step input schemas;
  - auth and profile DTOs;
  - the Problem Details shape ([ADR-0007](0007-flow-http-api-and-problem-details.md)).

  It depends on `zod` only.

- **API:** a small in-house integration (on the order of 50 lines, with tests):
  - a `ZodValidationPipe` that turns validation failures into a `validation-error` problem;
  - a decorator that attaches the schema to the route's OpenAPI metadata via `@nestjs/swagger`, after converting it with `z.toJSONSchema()`.
- **Step descriptors:** field `constraints` are generated from the step input schema with `z.toJSONSchema()`.
- **Client:** response types come from `libs/contracts`. Dedicated step components validate with the same schemas through Signal Forms' `validateStandardSchema()`; Zod implements the Standard Schema interface. The generic renderer validates from the descriptor constraints, which are themselves generated from the same schemas.

### Consequences

- Good, because a rule such as the password length lives in exactly one place.
- Good, because the client can validate with server rules without duplicating them.
- Good, because we control the NestJS integration and are not blocked by a third-party library's release cadence.
- Bad, because we own and must test the pipe and the OpenAPI decorator.
- Bad, because `class-validator` is the more common choice in NestJS teams. This ADR documents why we deviate from it.

### Confirmation

- `libs/contracts` is tagged `type:contracts`, so it may only import `zod` ([ADR-0002](0002-nx-monorepo.md)).
- Unit tests cover the validation pipe and the schema-to-OpenAPI conversion.

## Pros and Cons of the Options

### B — `nestjs-zod`

- Good, because the integration is ready-made and popular.
- Bad, because its latest release (5.6.0, November 2026) declares peer dependencies on `@nestjs/common` `^10 || ^11` and `@nestjs/swagger` up to `^11`, not on NestJS 12. Using it would require forcing peer dependencies. Revisit when it officially supports NestJS 12.

### C — `class-validator` + generated client

- Good, because it is the conventional NestJS approach, with mature OpenAPI support.
- Bad, because decorator-based classes cannot be shared with the Angular client, and per-step dynamic schemas are awkward to express as classes.

### D — Shared interfaces + `class-validator`

- Good, because types are shared.
- Bad, because the validation rules are still written twice and drift.
