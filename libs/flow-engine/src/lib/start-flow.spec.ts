import { isAwaitingCompletion } from './is-awaiting-completion';
import { startFlow } from './start-flow';
import type { FlowDefinition, StepDefinition } from './types';

type Ctx = { needsA?: boolean; needsB?: boolean; email?: string };

const NOW = new Date('2026-12-08T12:00:00.000Z');
const FIFTEEN_MINUTES = 15 * 60 * 1000;

const step = (
  id: string,
  when?: StepDefinition<Ctx>['when'],
): StepDefinition<Ctx> => ({
  id,
  kind: 'form',
  fields: [],
  maxAttempts: 5,
  when,
});

const flow = (steps: StepDefinition<Ctx>[]): FlowDefinition<Ctx> => ({
  type: 'test',
  ttl: FIFTEEN_MINUTES,
  steps,
});

const abc = flow([step('a'), step('b'), step('c')]);

describe('startFlow', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts on the first step with 0 attempts, version 1 and expiry at now + ttl (AC 1)', () => {
    const state = startFlow(abc, { id: 'flow-1', now: NOW, context: {} });

    expect(state).toEqual({
      id: 'flow-1',
      status: 'active',
      currentStepId: 'a',
      attempts: 0,
      context: {},
      version: 1,
      expiresAt: new Date('2026-12-08T12:15:00.000Z'),
    });
  });

  it('treats steps without a when predicate as applicable', () => {
    const state = startFlow(flow([step('a')]), {
      id: 'flow-1',
      now: NOW,
      context: {},
    });

    expect(state).toMatchObject({ currentStepId: 'a' });
  });

  it('skips the entry step when its when predicate is false (AC 2)', () => {
    const def = flow([step('a', (ctx) => ctx.needsA === true), step('b')]);

    const state = startFlow(def, {
      id: 'flow-1',
      now: NOW,
      context: { needsA: false },
    });

    expect(state).toMatchObject({ currentStepId: 'b' });
  });

  it('enters a conditional entry step when its predicate is true', () => {
    const def = flow([step('a', (ctx) => ctx.needsA === true), step('b')]);

    const state = startFlow(def, {
      id: 'flow-1',
      now: NOW,
      context: { needsA: true },
    });

    expect(state).toMatchObject({ currentStepId: 'a' });
  });

  it('skips several leading steps in a row', () => {
    const def = flow([
      step('a', (ctx) => ctx.needsA === true),
      step('b', (ctx) => ctx.needsB === true),
      step('c'),
    ]);

    const state = startFlow(def, { id: 'flow-1', now: NOW, context: {} });

    expect(state).toMatchObject({ currentStepId: 'c' });
  });

  it('passes the initial context to the when predicate', () => {
    const when = vi.fn(() => true);
    const context = { email: 'anna@example.com' };

    startFlow(flow([step('a', when)]), { id: 'flow-1', now: NOW, context });

    expect(when).toHaveBeenCalledWith(context);
  });

  it('awaits completion right away when no step applies (Q35)', () => {
    const def = flow([step('a', () => false), step('b', () => false)]);

    const state = startFlow(def, { id: 'flow-1', now: NOW, context: {} });

    expect(state).toMatchObject({ status: 'active', currentStepId: null });
    expect(isAwaitingCompletion(state)).toBe(true);
  });

  it('stores the initial context as given', () => {
    const context = { email: 'anna@example.com', needsB: true };

    const state = startFlow(abc, { id: 'flow-1', now: NOW, context });

    expect(state.context).toEqual(context);
  });

  it('takes time only from the given now, never from the system clock', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2000-01-01T00:00:00.000Z'));

    const state = startFlow(abc, { id: 'flow-1', now: NOW, context: {} });

    expect(state.expiresAt).toEqual(new Date(NOW.getTime() + FIFTEEN_MINUTES));
  });

  it('does not mutate or reuse the given now', () => {
    const now = new Date(NOW);

    const state = startFlow(abc, { id: 'flow-1', now, context: {} });

    expect(now).toEqual(NOW);
    expect(state.expiresAt).not.toBe(now);
  });
});
