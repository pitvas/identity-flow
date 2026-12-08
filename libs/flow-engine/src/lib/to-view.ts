import type {
  FlowDefinition,
  FlowState,
  FlowView,
  StepDescriptor,
} from './types';
import { findStepIndex } from './steps';

export function toView<Ctx, R>(
  def: FlowDefinition<Ctx>,
  state: FlowState<Ctx, R>,
): FlowView<R> {
  const base = {
    id: state.id,
    type: def.type,
    expiresAt: state.expiresAt.toISOString(),
  };

  switch (state.status) {
    case 'completed':
      return { ...base, state: 'completed', result: state.result };

    case 'failed':
      return { ...base, state: 'failed' };

    case 'active': {
      if (state.currentStepId === null) {
        throw new Error(
          `Flow "${state.id}" is awaiting completion and has no view`,
        );
      }

      const step = def.steps[findStepIndex(def, state.currentStepId)];
      const descriptor: StepDescriptor = {
        id: step.id,
        kind: step.kind,
        fields: step.fields,
        attemptsLeft: step.maxAttempts - state.attempts,
      };
      if (step.meta) {
        descriptor.meta = step.meta(state.context);
      }
      if (step.actions) {
        descriptor.actions = step.actions;
      }

      return { ...base, state: 'active', step: descriptor };
    }
  }
}
