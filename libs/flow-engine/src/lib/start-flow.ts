import { FlowDefinition, FlowState, StartFlowOptions } from './types';
import { findNextApplicableStep } from './steps';

export function startFlow<Ctx, R>(
  def: FlowDefinition<Ctx>,
  options: StartFlowOptions<Ctx>,
): FlowState<Ctx, R> {
  const firstStepId =
    findNextApplicableStep(def, 0, options.context)?.id ?? null;

  return {
    id: options.id,
    status: 'active',
    currentStepId: firstStepId,
    attempts: 0,
    context: options.context,
    version: 1,
    expiresAt: new Date(options.now.getTime() + def.ttl),
  };
}
