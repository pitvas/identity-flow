import { defineFlow } from './define-flow';
import { FlowDefinitionError } from './errors';
import type { FlowDefinition, StepDefinition } from './types';

type Ctx = Record<string, unknown>;

const step = (id: string, maxAttempts = 3): StepDefinition<Ctx> => ({
  id,
  kind: 'form',
  fields: [],
  maxAttempts,
});

const flow = (steps: StepDefinition<Ctx>[]): FlowDefinition<Ctx> => ({
  type: 'test',
  ttl: 15 * 60 * 1000,
  steps,
});

describe('defineFlow', () => {
  it('returns the very same definition when it is valid', () => {
    const def = flow([step('a'), step('b'), step('c')]);

    expect(defineFlow(def)).toBe(def);
  });

  it('accepts a single step with maxAttempts of exactly 1', () => {
    expect(() => defineFlow(flow([step('a', 1)]))).not.toThrow();
  });

  it('throws a FlowDefinitionError for an empty step list', () => {
    expect(() => defineFlow(flow([]))).toThrow(FlowDefinitionError);
  });

  it.each([
    { name: 'adjacent', ids: ['a', 'a'] },
    { name: 'non-adjacent', ids: ['a', 'b', 'a'] },
  ])('throws for $name duplicate step ids and names the id', ({ ids }) => {
    const def = flow(ids.map((id) => step(id)));

    expect(() => defineFlow(def)).toThrow(FlowDefinitionError);
    expect(() => defineFlow(def)).toThrow(/\ba\b/);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'throws for maxAttempts = %s and names the step',
    (maxAttempts) => {
      const def = flow([step('email'), step('email-code', maxAttempts)]);

      expect(() => defineFlow(def)).toThrow(FlowDefinitionError);
      expect(() => defineFlow(def)).toThrow(/email-code/);
    },
  );

  it('throws an error that is still a plain Error with a recognisable name', () => {
    expect.assertions(3);
    try {
      defineFlow(flow([]));
    } catch (error) {
      expect(error).toBeInstanceOf(FlowDefinitionError);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).name).toBe('FlowDefinitionError');
    }
  });
});
