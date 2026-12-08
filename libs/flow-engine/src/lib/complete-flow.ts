import { FlowState } from './types';
import { isAwaitingCompletion } from './is-awaiting-completion';

export function completeFlow<Ctx, R>(
  state: FlowState<Ctx, R>,
  result: R,
): FlowState<Ctx, R> {
  if (!isAwaitingCompletion(state)) {
    throw new Error(`Flow "${state.id}" is not awaiting completion`);
  }
  return {
    id: state.id,
    context: state.context,
    expiresAt: state.expiresAt,
    status: 'completed',
    result,
    version: state.version + 1,
  };
}
