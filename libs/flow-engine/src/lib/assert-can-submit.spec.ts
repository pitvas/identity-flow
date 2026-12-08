import { assertCanSubmit } from './assert-can-submit';
import type { FlowState } from './types';

type Ctx = Record<string, unknown>;

const EXPIRES_AT = new Date('2026-12-08T12:15:00.000Z');
const BEFORE_EXPIRY = new Date('2026-12-08T12:14:59.999Z');
const AFTER_EXPIRY = new Date('2026-12-08T13:00:00.000Z');

const common = { id: 'flow-1', context: {}, version: 3, expiresAt: EXPIRES_AT };

const active = (currentStepId: string | null): FlowState<Ctx, string> => ({
  ...common,
  status: 'active',
  currentStepId,
  attempts: 0,
});

const completed: FlowState<Ctx, string> = {
  ...common,
  status: 'completed',
  result: 'done',
};

const failed: FlowState<Ctx, string> = {
  ...common,
  status: 'failed',
  failReason: 'attempts-exhausted',
};

describe('assertCanSubmit', () => {
  it('allows a submission to the current step of an active, unexpired flow', () => {
    expect(assertCanSubmit(active('a'), 'a', BEFORE_EXPIRY)).toEqual({
      ok: true,
      data: undefined,
    });
  });

  it('returns wrong-step when the submission targets another step (AC 3)', () => {
    expect(assertCanSubmit(active('a'), 'b', BEFORE_EXPIRY)).toEqual({
      ok: false,
      error: { type: 'wrong-step' },
    });
  });

  it('returns wrong-step for any step while the flow awaits completion', () => {
    expect(assertCanSubmit(active(null), 'a', BEFORE_EXPIRY)).toEqual({
      ok: false,
      error: { type: 'wrong-step' },
    });
  });

  it('treats the exact expiry instant as expired (now >= expiresAt)', () => {
    const now = new Date(EXPIRES_AT.getTime());

    expect(assertCanSubmit(active('a'), 'a', now)).toEqual({
      ok: false,
      error: { type: 'flow-expired' },
    });
  });

  it('still accepts a submission 1 ms before expiry', () => {
    expect(assertCanSubmit(active('a'), 'a', BEFORE_EXPIRY).ok).toBe(true);
  });

  it.each([
    { name: 'active flow, current step', state: active('a'), stepId: 'a' },
    { name: 'active flow, wrong step', state: active('a'), stepId: 'b' },
    { name: 'flow awaiting completion', state: active(null), stepId: 'a' },
    { name: 'completed flow', state: completed, stepId: 'a' },
    { name: 'failed flow', state: failed, stepId: 'a' },
  ])(
    'reports flow-expired before anything else: $name (AC 4)',
    ({ state, stepId }) => {
      expect(assertCanSubmit(state, stepId, AFTER_EXPIRY)).toEqual({
        ok: false,
        error: { type: 'flow-expired' },
      });
    },
  );

  it.each(['a', 'unknown-step'])(
    'returns flow-completed for a completed flow, whatever the step (%s)',
    (stepId) => {
      expect(assertCanSubmit(completed, stepId, BEFORE_EXPIRY)).toEqual({
        ok: false,
        error: { type: 'flow-completed' },
      });
    },
  );

  it.each(['a', 'unknown-step'])(
    'returns flow-failed for a failed flow, whatever the step (%s)',
    (stepId) => {
      expect(assertCanSubmit(failed, stepId, BEFORE_EXPIRY)).toEqual({
        ok: false,
        error: { type: 'flow-failed' },
      });
    },
  );
});
