import { FlowDefinition, FlowState, StepOutcome } from './types';
import { findNextApplicableStep, findStepIndex } from './steps';

export function applyOutcome<Ctx, R>(
  def: FlowDefinition<Ctx>,
  state: FlowState<Ctx, R>,
  outcome: StepOutcome<Ctx>,
): FlowState<Ctx, R> {
  if (state.status !== 'active' || state.currentStepId === null) {
    throw new Error(
      `Flow "${state.id}" has no current step to apply an outcome to`,
    );
  }

  const index = findStepIndex(def, state.currentStepId);
  const base = {
    id: state.id,
    context: state.context,
    expiresAt: state.expiresAt,
    version: state.version + 1,
  };

  switch (outcome.type) {
    case 'reject': {
      const attempts = state.attempts + 1;
      if (attempts >= def.steps[index].maxAttempts) {
        return { ...base, status: 'failed', failReason: 'attempts-exhausted' };
      }

      return {
        ...base,
        status: 'active',
        currentStepId: state.currentStepId,
        attempts,
      };
    }
    case 'fail':
      return { ...base, status: 'failed', failReason: outcome.reason };
    case 'advance': {
      const context = { ...state.context, ...outcome.contextPatch };
      const next = findNextApplicableStep(def, index + 1, context);
      return {
        ...base,
        context,
        status: 'active',
        currentStepId: next?.id ?? null,
        attempts: 0,
      };
    }
  }
}
