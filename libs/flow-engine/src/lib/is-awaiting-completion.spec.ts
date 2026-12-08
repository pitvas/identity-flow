import { isAwaitingCompletion } from './is-awaiting-completion';
import type { FlowState } from './types';

type Ctx = Record<string, unknown>;

const common = {
  id: 'flow-1',
  context: {},
  version: 1,
  expiresAt: new Date('2026-12-08T12:15:00.000Z'),
};

describe('isAwaitingCompletion', () => {
  it.each([
    {
      name: 'an active flow without a current step',
      state: { ...common, status: 'active', currentStepId: null, attempts: 0 },
      expected: true,
    },
    {
      name: 'an active flow on a step',
      state: { ...common, status: 'active', currentStepId: 'a', attempts: 0 },
      expected: false,
    },
    {
      name: 'a completed flow',
      state: { ...common, status: 'completed', result: 'done' },
      expected: false,
    },
    {
      name: 'a failed flow',
      state: { ...common, status: 'failed', failReason: 'attempts-exhausted' },
      expected: false,
    },
  ] as { name: string; state: FlowState<Ctx, string>; expected: boolean }[])(
    'is $expected for $name',
    ({ state, expected }) => {
      expect(isAwaitingCompletion(state)).toBe(expected);
    },
  );

  it('narrows the type: after the check currentStepId is null', () => {
    const state: FlowState<Ctx, string> = {
      ...common,
      status: 'active',
      currentStepId: null,
      attempts: 0,
    };

    if (isAwaitingCompletion(state)) {
      expectTypeOf(state.currentStepId).toEqualTypeOf<null>();
      expectTypeOf(state.attempts).toEqualTypeOf<number>();
    }
  });
});
