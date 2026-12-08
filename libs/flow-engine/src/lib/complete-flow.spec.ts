import { completeFlow } from './complete-flow';
import type { FlowState } from './types';

type Ctx = { userId?: string };
type LoginResult = { kind: 'authenticated'; accessToken: string };

const EXPIRES_AT = new Date('2026-12-08T12:15:00.000Z');
const RESULT: LoginResult = { kind: 'authenticated', accessToken: 'token' };

const common = {
  id: 'flow-1',
  context: { userId: 'u-1' },
  version: 4,
  expiresAt: EXPIRES_AT,
};

const awaiting: FlowState<Ctx, LoginResult> = {
  ...common,
  status: 'active',
  currentStepId: null,
  attempts: 0,
};

describe('completeFlow', () => {
  it('completes a flow awaiting completion with the given result (AC 8)', () => {
    expect(completeFlow(awaiting, RESULT)).toEqual({
      id: 'flow-1',
      status: 'completed',
      result: RESULT,
      context: { userId: 'u-1' },
      version: 5,
      expiresAt: EXPIRES_AT,
    });
  });

  it('drops the step bookkeeping of the active state', () => {
    const completed = completeFlow(awaiting, RESULT);

    expect(completed).not.toHaveProperty('currentStepId');
    expect(completed).not.toHaveProperty('attempts');
  });

  it('keeps the result exactly as given', () => {
    const completed = completeFlow(awaiting, RESULT);

    expect(completed.status === 'completed' && completed.result).toBe(RESULT);
  });

  it('does not mutate the input state', () => {
    const state = Object.freeze({ ...awaiting });
    const snapshot = structuredClone(state);

    completeFlow(state, RESULT);

    expect(state).toEqual(snapshot);
  });

  describe('misuse (Q37: programmer errors throw)', () => {
    it.each([
      {
        name: 'steps remain',
        state: { ...awaiting, currentStepId: 'terms' } as FlowState<
          Ctx,
          LoginResult
        >,
      },
      {
        name: 'the flow is already completed',
        state: {
          ...common,
          status: 'completed',
          result: RESULT,
        } as FlowState<Ctx, LoginResult>,
      },
      {
        name: 'the flow has failed',
        state: {
          ...common,
          status: 'failed',
          failReason: 'attempts-exhausted',
        } as FlowState<Ctx, LoginResult>,
      },
    ])('throws when $name', ({ state }) => {
      expect(() => completeFlow(state, RESULT)).toThrow(
        /flow-1.*not awaiting completion/,
      );
    });
  });
});
