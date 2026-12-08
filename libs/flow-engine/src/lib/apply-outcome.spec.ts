import { applyOutcome } from './apply-outcome';
import { isAwaitingCompletion } from './is-awaiting-completion';
import type { FlowDefinition, FlowState, StepOutcome } from './types';

type Ctx = {
  email?: string;
  userId?: string;
  needsB?: boolean;
  needsC?: boolean;
  profile?: { name: string; locale?: string };
};

const EXPIRES_AT = new Date('2026-12-08T12:15:00.000Z');

// a (5 attempts) → b (3 attempts, only if needsB) → c (1 attempt)
const def: FlowDefinition<Ctx> = {
  type: 'test',
  ttl: 15 * 60 * 1000,
  steps: [
    { id: 'a', kind: 'form', fields: [], maxAttempts: 5 },
    {
      id: 'b',
      kind: 'form',
      fields: [],
      maxAttempts: 3,
      when: (ctx) => ctx.needsB === true,
    },
    { id: 'c', kind: 'form', fields: [], maxAttempts: 1 },
  ],
};

const active = (
  currentStepId: string | null,
  attempts = 0,
  context: Ctx = {},
): FlowState<Ctx, string> => ({
  id: 'flow-1',
  status: 'active',
  currentStepId,
  attempts,
  context,
  version: 1,
  expiresAt: EXPIRES_AT,
});

const reject: StepOutcome<Ctx> = { type: 'reject' };
const advance = (contextPatch?: Partial<Ctx>): StepOutcome<Ctx> => ({
  type: 'advance',
  contextPatch,
});

const applyTimes = (
  state: FlowState<Ctx, string>,
  outcome: StepOutcome<Ctx>,
  times: number,
): FlowState<Ctx, string> => {
  let next = state;
  for (let i = 0; i < times; i++) {
    next = applyOutcome(def, next, outcome);
  }
  return next;
};

describe('applyOutcome', () => {
  describe('reject', () => {
    it('counts a failed attempt and stays on the same step', () => {
      expect(applyOutcome(def, active('a'), reject)).toEqual({
        ...active('a', 1),
        version: 2,
      });
    });

    it('keeps the flow active for 4 rejects and fails it on the 5th (AC 5)', () => {
      let state = active('a');
      for (let attempt = 1; attempt <= 4; attempt++) {
        state = applyOutcome(def, state, reject);
        expect(state).toMatchObject({
          status: 'active',
          currentStepId: 'a',
          attempts: attempt,
        });
      }

      expect(applyOutcome(def, state, reject)).toEqual({
        id: 'flow-1',
        status: 'failed',
        failReason: 'attempts-exhausted',
        context: {},
        version: 6,
        expiresAt: EXPIRES_AT,
      });
    });

    it('fails on the very first reject when maxAttempts is 1', () => {
      expect(applyOutcome(def, active('c'), reject)).toMatchObject({
        status: 'failed',
        failReason: 'attempts-exhausted',
      });
    });

    it('counts attempts per step: rejects on a do not reduce the attempts of b', () => {
      const onA = applyTimes(active('a'), reject, 4);
      const onB = applyOutcome(def, onA, advance({ needsB: true }));
      expect(onB).toMatchObject({ currentStepId: 'b', attempts: 0 });

      const twiceRejectedB = applyTimes(onB, reject, 2);
      expect(twiceRejectedB).toMatchObject({
        status: 'active',
        currentStepId: 'b',
        attempts: 2,
      });
      expect(applyOutcome(def, twiceRejectedB, reject)).toMatchObject({
        status: 'failed',
        failReason: 'attempts-exhausted',
      });
    });
  });

  describe('advance', () => {
    it('merges the patch and keeps the keys that are not in it (AC 6)', () => {
      const state = active('a', 0, {
        email: 'anna@example.com',
        userId: 'u-0',
      });

      const next = applyOutcome(def, state, advance({ userId: 'u-1' }));

      expect(next.context).toEqual({
        email: 'anna@example.com',
        userId: 'u-1',
      });
    });

    it('merges shallowly: a nested object in the patch replaces the old one', () => {
      const state = active('a', 0, { profile: { name: 'Anna', locale: 'pl' } });

      const next = applyOutcome(
        def,
        state,
        advance({ profile: { name: 'Ann' } }),
      );

      expect(next.context).toEqual({ profile: { name: 'Ann' } });
    });

    it('keeps the context as it was when there is no patch', () => {
      const state = active('a', 0, { email: 'anna@example.com' });

      const next = applyOutcome(def, state, advance());

      expect(next.context).toEqual({ email: 'anna@example.com' });
    });

    it('moves to the next step with a fresh attempt counter (AC 6)', () => {
      const next = applyOutcome(def, active('a', 3), advance({ needsB: true }));

      expect(next).toMatchObject({
        status: 'active',
        currentStepId: 'b',
        attempts: 0,
      });
    });

    it.each([
      { name: 'needsB is false', patch: { needsB: false } },
      { name: 'needsB is missing', patch: {} },
    ])('skips b and lands on c when $name (AC 7)', ({ patch }) => {
      expect(applyOutcome(def, active('a'), advance(patch))).toMatchObject({
        currentStepId: 'c',
      });
    });

    it('evaluates when against the merged context, not the old one', () => {
      const enable = applyOutcome(
        def,
        active('a', 0, { needsB: false }),
        advance({ needsB: true }),
      );
      const disable = applyOutcome(
        def,
        active('a', 0, { needsB: true }),
        advance({ needsB: false }),
      );

      expect(enable).toMatchObject({ currentStepId: 'b' });
      expect(disable).toMatchObject({ currentStepId: 'c' });
    });

    it('only looks forward: steps before the current one are never re-entered', () => {
      expect(applyOutcome(def, active('b'), advance())).toMatchObject({
        currentStepId: 'c',
      });
    });

    it('awaits completion after the last step (AC 8)', () => {
      const next = applyOutcome(def, active('c'), advance());

      expect(next).toMatchObject({ status: 'active', currentStepId: null });
      expect(isAwaitingCompletion(next)).toBe(true);
    });

    it('awaits completion when every remaining step is skipped', () => {
      const conditionalTail: FlowDefinition<Ctx> = {
        ...def,
        steps: [
          { id: 'a', kind: 'form', fields: [], maxAttempts: 5 },
          {
            id: 'b',
            kind: 'form',
            fields: [],
            maxAttempts: 3,
            when: (ctx) => ctx.needsB === true,
          },
          {
            id: 'c',
            kind: 'form',
            fields: [],
            maxAttempts: 1,
            when: (ctx) => ctx.needsC === true,
          },
        ],
      };

      const next = applyOutcome(conditionalTail, active('a'), advance());

      expect(isAwaitingCompletion(next)).toBe(true);
    });
  });

  describe('fail', () => {
    it('fails the flow with the given reason (AC 9)', () => {
      const next = applyOutcome(def, active('b', 1), {
        type: 'fail',
        reason: 'account-locked',
      });

      expect(next).toEqual({
        id: 'flow-1',
        status: 'failed',
        failReason: 'account-locked',
        context: {},
        version: 2,
        expiresAt: EXPIRES_AT,
      });
    });
  });

  describe('every transition', () => {
    it.each([
      { name: 'reject', outcome: reject },
      {
        name: 'reject that exhausts attempts',
        outcome: reject,
        start: active('c'),
      },
      { name: 'advance', outcome: advance({ needsB: true }) },
      {
        name: 'fail',
        outcome: { type: 'fail', reason: 'any' } as StepOutcome<Ctx>,
      },
    ])(
      'increments version and keeps id and expiresAt: $name (AC 10)',
      ({ outcome, start }) => {
        const state = { ...(start ?? active('a')), version: 7 };

        const next = applyOutcome(def, state, outcome);

        expect(next.version).toBe(8);
        expect(next.id).toBe('flow-1');
        expect(next.expiresAt).toBe(EXPIRES_AT);
      },
    );

    it.each([
      { name: 'reject', outcome: reject },
      { name: 'advance', outcome: advance({ userId: 'u-1', needsB: true }) },
      {
        name: 'fail',
        outcome: { type: 'fail', reason: 'any' } as StepOutcome<Ctx>,
      },
    ])('never mutates the input state or its context: $name', ({ outcome }) => {
      const context = Object.freeze({ email: 'anna@example.com' });
      const state = Object.freeze(active('a', 2, context));
      const snapshot = structuredClone(state);

      applyOutcome(def, state, outcome);

      expect(state).toEqual(snapshot);
    });
  });

  describe('misuse (Q37: programmer errors throw)', () => {
    it.each([
      {
        name: 'a failed flow',
        state: {
          ...active('a'),
          status: 'failed',
          failReason: 'attempts-exhausted',
        } as FlowState<Ctx, string>,
      },
      {
        name: 'a completed flow',
        state: {
          ...active('a'),
          status: 'completed',
          result: 'done',
        } as FlowState<Ctx, string>,
      },
      { name: 'a flow awaiting completion', state: active(null) },
    ])('throws for $name', ({ state }) => {
      expect(() => applyOutcome(def, state, reject)).toThrow(/flow-1/);
    });

    it('throws when the current step is not part of the definition', () => {
      expect(() => applyOutcome(def, active('zzz'), reject)).toThrow(/zzz/);
    });
  });
});
