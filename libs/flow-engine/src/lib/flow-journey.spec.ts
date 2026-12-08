// End-to-end journeys through the public API only (src/index.ts),
// the way the API layer (#3) will drive the engine.
import type { FieldDescriptor } from '@identity-flow/contracts';
import * as engine from '../index';
import {
  applyOutcome,
  assertCanSubmit,
  completeFlow,
  defineFlow,
  isAwaitingCompletion,
  startFlow,
  toView,
  type FlowState,
  type StepOutcome,
} from '../index';

type LoginCtx = { email?: string; userId?: string; termsUpToDate?: boolean };
type LoginResult = { kind: 'authenticated'; accessToken: string };

const NOW = new Date('2026-12-08T12:00:00.000Z');
const ONE_MINUTE_LATER = new Date('2026-12-08T12:01:00.000Z');
const TOO_LATE = new Date('2026-12-08T12:15:00.000Z');

const emailField: FieldDescriptor = {
  name: 'email',
  type: 'email',
  label: 'Email',
  required: true,
};
const passwordField: FieldDescriptor = {
  name: 'password',
  type: 'password',
  label: 'Password',
  required: true,
};

const login = defineFlow<LoginCtx>({
  type: 'login',
  ttl: 15 * 60 * 1000,
  steps: [
    {
      id: 'credentials',
      kind: 'form',
      fields: [emailField, passwordField],
      maxAttempts: 5,
    },
    {
      id: 'terms',
      kind: 'consent',
      fields: [],
      maxAttempts: 3,
      when: (ctx) => ctx.termsUpToDate === false,
    },
  ],
});

const RESULT: LoginResult = { kind: 'authenticated', accessToken: 'token' };

const start = () =>
  startFlow<LoginCtx, LoginResult>(login, {
    id: 'flow-1',
    now: NOW,
    context: {},
  });

const submit = (
  state: FlowState<LoginCtx, LoginResult>,
  stepId: string,
  outcome: StepOutcome<LoginCtx>,
) => {
  expect(assertCanSubmit(state, stepId, ONE_MINUTE_LATER)).toEqual({
    ok: true,
    data: undefined,
  });
  return applyOutcome(login, state, outcome);
};

describe('flow journeys through the public API', () => {
  it('signs in straight away when the terms are up to date', () => {
    let state = start();
    expect(toView(login, state)).toMatchObject({
      type: 'login',
      state: 'active',
      step: { id: 'credentials', attemptsLeft: 5 },
    });

    state = submit(state, 'credentials', {
      type: 'advance',
      contextPatch: { userId: 'u-1', termsUpToDate: true },
    });
    expect(isAwaitingCompletion(state)).toBe(true);

    state = completeFlow(state, RESULT);
    expect(toView(login, state)).toEqual({
      id: 'flow-1',
      type: 'login',
      expiresAt: '2026-12-08T12:15:00.000Z',
      state: 'completed',
      result: RESULT,
    });
    expect(state.version).toBe(3);
  });

  it('asks for consent first when the terms are outdated', () => {
    let state = start();

    state = submit(state, 'credentials', {
      type: 'advance',
      contextPatch: { userId: 'u-1', termsUpToDate: false },
    });
    expect(toView(login, state)).toMatchObject({
      state: 'active',
      step: { id: 'terms', kind: 'consent', attemptsLeft: 3 },
    });
    expect(assertCanSubmit(state, 'credentials', ONE_MINUTE_LATER)).toEqual({
      ok: false,
      error: { type: 'wrong-step' },
    });

    state = submit(state, 'terms', { type: 'advance' });
    state = completeFlow(state, RESULT);

    expect(toView(login, state)).toMatchObject({ state: 'completed' });
    expect(state.version).toBe(4);
  });

  it('fails after 5 wrong passwords and then refuses further submissions', () => {
    let state = start();
    for (let attempt = 1; attempt <= 4; attempt++) {
      state = submit(state, 'credentials', { type: 'reject' });
      expect(toView(login, state)).toMatchObject({
        step: { attemptsLeft: 5 - attempt },
      });
    }

    state = submit(state, 'credentials', { type: 'reject' });

    expect(toView(login, state)).toStrictEqual({
      id: 'flow-1',
      type: 'login',
      expiresAt: '2026-12-08T12:15:00.000Z',
      state: 'failed',
    });
    expect(assertCanSubmit(state, 'credentials', ONE_MINUTE_LATER)).toEqual({
      ok: false,
      error: { type: 'flow-failed' },
    });
  });

  it('treats a flow as expired once its TTL has passed', () => {
    expect(assertCanSubmit(start(), 'credentials', TOO_LATE)).toEqual({
      ok: false,
      error: { type: 'flow-expired' },
    });
  });

  it('keeps step lookup helpers out of the public API', () => {
    expect(engine).not.toHaveProperty('findStepIndex');
    expect(engine).not.toHaveProperty('findNextApplicableStep');
  });
});
