import type { FieldDescriptor } from '@identity-flow/contracts';

export interface StepDefinition<Ctx> {
  id: string;
  kind: string;
  fields: FieldDescriptor[];
  maxAttempts: number;
  when?: (ctx: Ctx) => boolean;
  meta?: (ctx: Ctx) => Record<string, unknown>;
  actions?: { id: string }[];
}

export interface StepDescriptor {
  id: string;
  kind: string;
  fields: FieldDescriptor[];
  attemptsLeft: number;
  meta?: Record<string, unknown>;
  actions?: { id: string }[];
}

export interface FlowDefinition<Ctx> {
  type: string;
  ttl: number;
  steps: StepDefinition<Ctx>[];
}

export type FailReason = string;

type FlowStateBase<Ctx> = {
  id: string;
  context: Ctx;
  version: number;
  expiresAt: Date;
};

export type FlowState<Ctx, R> = FlowStateBase<Ctx> &
  (
    | { status: 'active'; currentStepId: string | null; attempts: number }
    | { status: 'completed'; result: R }
    | { status: 'failed'; failReason: FailReason }
  );

export type StepOutcome<Ctx> =
  | { type: 'advance'; contextPatch?: Partial<Ctx> }
  | { type: 'reject' }
  | { type: 'fail'; reason: FailReason };

export type StartFlowOptions<Ctx> = {
  id: string;
  now: Date;
  context: Ctx;
};

export type FlowView<R> = { id: string; type: string; expiresAt: string } & (
  | { state: 'active'; step: StepDescriptor }
  | { state: 'failed' }
  | { state: 'completed'; result: R }
);
