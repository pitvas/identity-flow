import { FlowState } from './types';

export type AwaitingCompletionState<Ctx, R> = Extract<
  FlowState<Ctx, R>,
  { status: 'active' }
> & { currentStepId: null };

export function isAwaitingCompletion<Ctx, R>(
  state: FlowState<Ctx, R>,
): state is AwaitingCompletionState<Ctx, R> {
  return state.status === 'active' && state.currentStepId === null;
}
