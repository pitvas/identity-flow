import { FlowDefinition, StepDefinition } from './types';

export function findStepIndex<Ctx>(
  def: FlowDefinition<Ctx>,
  stepId: string,
): number {
  const index = def.steps.findIndex((step) => step.id === stepId);
  if (index === -1) {
    throw new Error(`Step "${stepId}" is not part of this flow definition`);
  }

  return index;
}

export function findNextApplicableStep<Ctx>(
  def: FlowDefinition<Ctx>,
  fromIndex: number,
  ctx: Ctx,
): StepDefinition<Ctx> | undefined {
  return def.steps.slice(fromIndex).find((s) => !s.when || s.when(ctx));
}
