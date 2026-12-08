import { FlowDefinition } from './types';
import { FlowDefinitionError } from './errors';

export function defineFlow<Ctx>(def: FlowDefinition<Ctx>): FlowDefinition<Ctx> {
  const uniqueSteps = new Set<string>();

  if (!def.steps.length) {
    throw new FlowDefinitionError('Flow must have at least one step');
  }

  def.steps.forEach((step) => {
    if (uniqueSteps.has(step.id)) {
      throw new FlowDefinitionError(`Duplicate step id ${step.id}`);
    }

    if (!Number.isInteger(step.maxAttempts) || step.maxAttempts < 1) {
      throw new FlowDefinitionError(`Max attempts is invalid for ${step.id}`);
    }

    uniqueSteps.add(step.id);
  });

  return def;
}
