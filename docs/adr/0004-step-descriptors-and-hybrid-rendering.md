---
status: accepted
date: 2026-12-07
---

# Step descriptors and hybrid client rendering

## Context and Problem Statement

The server decides which step comes next ([ADR-0003](0003-server-driven-flow-engine.md)). How does the client know how to render a step?

If the client only renders screens it already knows, the server can reorder or skip steps, but it cannot add a new input screen without a client release. That defeats half of the purpose of server-driven flows. On the other hand, a fully generic renderer gives a poor experience on the screens that matter most, such as one-time code entry.

## Decision Drivers

- The server can introduce a simple new input step (for example "date of birth") without a client release.
- Key screens (one-time code, consent document, later TOTP enrollment) keep a purpose-built UX.
- The server stays the single authority on validation; client-side validation is a UX aid only.

## Considered Options

- A: Registry of known components keyed by step kind
- B: Fully schema-driven rendering (generic UI nodes only)
- C: Hybrid: every step carries field descriptors; known kinds get a dedicated component, everything else uses a generic form renderer

## Decision Outcome

Chosen option: "C — hybrid".

Every step descriptor has the same shape (defined with Zod in `libs/contracts`):

```ts
interface StepDescriptor {
  id: string; // 'email-code'
  kind: string; // 'form' | 'otp' | 'consent' | ...
  fields: FieldDescriptor[];
  meta?: Record<string, unknown>; // kind-specific data, e.g. { maskedEmail, resendAvailableAt }
  actions?: { id: string }[]; // secondary actions, e.g. [{ id: 'resend' }]
  attemptsLeft: number; // computed by the engine: maxAttempts - attempts
}

interface FieldDescriptor {
  name: string;
  type: 'email' | 'password' | 'text' | 'otp' | 'checkbox';
  label: string; // English default text; i18n keys come in v0.3
  required: boolean;
  autocomplete?: string; // 'email' | 'new-password' | 'one-time-code' | ...
  constraints?: {
    // a subset of JSON Schema
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    format?: 'email';
  };
}
```

- On the server, `constraints` are generated from the step's Zod input schema with `z.toJSONSchema()`, so a rule is defined once ([ADR-0006](0006-zod-contracts.md)). UI hints such as `type`, `label` and `autocomplete` are declared next to the schema in the step definition.
- `attemptsLeft` is a field of its own, not part of `meta`: the engine computes it from the step's `maxAttempts`, while `meta` holds data that the flow itself provides.
- On the client, a `StepHost` component looks up `kind` in a registry of step components (`otp`, `consent`). If there is no match, it renders `GenericFormStep`, which builds a Signal Form from `fields[]` and maps `constraints` to Signal Forms validators.

### Consequences

- Good, because a new simple step needs only a server change. This removes the main limitation of client-sequenced designs.
- Good, because the important screens are still hand-crafted.
- Good, because the generic path is exercised by real steps (`email`, `account`, `credentials`, `new-password`), so it does not rot unused.
- Bad, because there are two rendering paths to maintain and test.
- Bad, because the generic renderer supports only the constraint subset above. A step needing richer validation has to be a dedicated `kind`.

### Confirmation

- Unit tests for the constraint-to-validator mapping.
- A component test renders `StepHost` with a descriptor whose id, kind and fields the client has never seen, and checks that the generic renderer shows and validates it.

## Pros and Cons of the Options

### A — Registry only

- Good, because every screen is purpose-built.
- Bad, because a new input screen always needs a client release.

### B — Fully schema-driven

- Good, because there is maximum flexibility and a single rendering path.
- Bad, because every screen looks like a generic form, and special interactions (6-box code input with paste, QR enrollment) need escape hatches anyway.
