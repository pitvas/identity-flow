export type FlowError =
  | { type: 'wrong-step' }
  | { type: 'flow-expired' }
  | { type: 'flow-completed' }
  | { type: 'flow-failed' };

export class FlowDefinitionError extends Error {
  override name = 'FlowDefinitionError';
}
