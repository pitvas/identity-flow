---
status: accepted
date: 2026-12-07
---

# Frontend architecture

## Context and Problem Statement

The Angular client must render server-driven steps ([ADR-0004](0004-step-descriptors-and-hybrid-rendering.md)), manage an in-memory session ([ADR-0005](0005-tokens-and-sessions.md)) and stay maintainable as flows grow. Which Angular building blocks and conventions do we use?

## Decision Drivers

- Use the current, stable Angular APIs (Angular 22) rather than legacy patterns.
- Keep state explicit and testable without `TestBed` where possible.
- Make errors visible: no interceptor that swallows them or changes state as a hidden side effect.
- Be accessible by default.

## Decision Outcome

| Concern          | Choice                                                                                                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change detection | Zoneless (default for new Angular 22 apps), signals everywhere, `OnPush` components                                                                                                                                 |
| Components       | Standalone; `input()`, `output()` and `model()` signal APIs; built-in control flow (`@if`, `@for`)                                                                                                                  |
| UI kit           | Angular Material 3 + CDK with a custom theme; no second UI library                                                                                                                                                  |
| State            | NgRx Signal Store: a `FlowStore` per flow page, a root `SessionStore`                                                                                                                                               |
| Forms            | Signal Forms (`@angular/forms/signals`, stable since 22.0), including `validateStandardSchema()` with the Zod schemas from `libs/contracts`                                                                         |
| Dynamic steps    | `StepHost` creates the step component with `ViewContainerRef.createComponent` and its `inputBinding`/`outputBinding` APIs, choosing it from a kind→component registry provided through DI                           |
| Routing          | Lazy routes per feature; functional guards (`authGuard`, `guestGuard`); the flow id kept in the `?flow=` query parameter                                                                                            |
| HTTP             | Functional interceptors with no side effects beyond their purpose: one adds the bearer token, one performs the single-flight refresh. Errors are converted to typed `Problem` values and rethrown, never swallowed. |
| Structure        | Feature folders (`flows/`, `session/`, `profile/`, `shell/`); shared UI lives in the app until a second consumer appears                                                                                            |
| Strictness       | `strict: true`, `strictTemplates`, no `any` (lint error)                                                                                                                                                            |
| Accessibility    | Labelled controls, errors announced through `aria-live`, focus moves to the step heading on every step change, visible focus styles                                                                                 |

**Branching on route URLs in stores is not allowed.** A store method receives what it needs as arguments, such as the flow type.

### Consequences

- Good, because the code uses current Angular idioms that interviewers and new team members expect.
- Good, because the `FlowStore` logic is plain TypeScript around an HTTP port, so its state machine can be unit-tested without the DOM.
- Bad, because Signal Forms and component input bindings are recent APIs with fewer community examples than Reactive Forms.

### Confirmation

- ESLint (`angular-eslint`, `typescript-eslint` strict) runs in CI.
- `FlowStore` and `SessionStore` have unit tests; the step components have Testing Library tests ([ADR-0011](0011-testing-strategy.md)).
