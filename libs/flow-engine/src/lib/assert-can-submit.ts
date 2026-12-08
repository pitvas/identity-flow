import { FlowError } from './errors';
import { FlowState } from './types';
import { Result } from './result';

export function assertCanSubmit<Ctx, R>(
  state: FlowState<Ctx, R>,
  stepId: string,
  now: Date,
): Result<void, FlowError> {
  if (now.getTime() >= state.expiresAt.getTime()) {
    return { ok: false, error: { type: 'flow-expired' } };
  }

  if (state.status === 'active' && stepId !== state.currentStepId) {
    return { ok: false, error: { type: 'wrong-step' } };
  }

  if (state.status === 'completed') {
    return { ok: false, error: { type: 'flow-completed' } };
  }

  if (state.status === 'failed') {
    return { ok: false, error: { type: 'flow-failed' } };
  }

  return { ok: true, data: undefined };
}
