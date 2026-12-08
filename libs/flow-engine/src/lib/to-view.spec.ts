import type { FieldDescriptor } from '@identity-flow/contracts';
import { toView } from './to-view';
import type { FlowDefinition, FlowState, FlowView } from './types';

type Ctx = { email: string; codeHash: string };
type Result = { kind: 'password-changed' };

const SECRET_HASH = 'SECRET-HASH-1234';
const CONTEXT: Ctx = { email: 'anna@example.com', codeHash: SECRET_HASH };
const EXPIRES_AT = new Date('2026-12-08T12:15:00.000Z');

const emailField: FieldDescriptor = {
  name: 'email',
  type: 'email',
  label: 'Email',
  required: true,
  autocomplete: 'email',
};
const codeField: FieldDescriptor = {
  name: 'code',
  type: 'otp',
  label: 'Code',
  required: true,
  autocomplete: 'one-time-code',
};

const mask = (email: string) =>
  `${email[0]}***${email.slice(email.indexOf('@'))}`;

const def: FlowDefinition<Ctx> = {
  type: 'recovery',
  ttl: 15 * 60 * 1000,
  steps: [
    { id: 'email', kind: 'form', fields: [emailField], maxAttempts: 5 },
    {
      id: 'email-code',
      kind: 'otp',
      fields: [codeField],
      maxAttempts: 3,
      actions: [{ id: 'resend' }],
      meta: (ctx) => ({ maskedEmail: mask(ctx.email) }),
    },
  ],
};

const common = {
  id: 'flow-1',
  context: CONTEXT,
  version: 7,
  expiresAt: EXPIRES_AT,
};

const active = (
  currentStepId: string | null,
  attempts = 0,
): FlowState<Ctx, Result> => ({
  ...common,
  status: 'active',
  currentStepId,
  attempts,
});

const completed: FlowState<Ctx, Result> = {
  ...common,
  status: 'completed',
  result: { kind: 'password-changed' },
};

const failed: FlowState<Ctx, Result> = {
  ...common,
  status: 'failed',
  failReason: 'attempts-exhausted',
};

describe('toView', () => {
  describe('active flow', () => {
    it('describes the current step: id, kind, fields, meta, actions, attemptsLeft (AC 11)', () => {
      expect(toView(def, active('email-code', 1))).toStrictEqual({
        id: 'flow-1',
        type: 'recovery',
        expiresAt: '2026-12-08T12:15:00.000Z',
        state: 'active',
        step: {
          id: 'email-code',
          kind: 'otp',
          fields: [codeField],
          attemptsLeft: 2,
          meta: { maskedEmail: 'a***@example.com' },
          actions: [{ id: 'resend' }],
        },
      });
    });

    it('leaves meta and actions out when the step has none', () => {
      const view = toView(def, active('email'));

      expect(view).toStrictEqual({
        id: 'flow-1',
        type: 'recovery',
        expiresAt: '2026-12-08T12:15:00.000Z',
        state: 'active',
        step: {
          id: 'email',
          kind: 'form',
          fields: [emailField],
          attemptsLeft: 5,
        },
      });
    });

    it.each([
      { attempts: 0, attemptsLeft: 5 },
      { attempts: 1, attemptsLeft: 4 },
      { attempts: 4, attemptsLeft: 1 },
    ])(
      'exposes attemptsLeft = $attemptsLeft after $attempts rejects (AC 5)',
      ({ attempts, attemptsLeft }) => {
        expect(toView(def, active('email', attempts))).toMatchObject({
          step: { attemptsLeft },
        });
      },
    );

    it('computes meta from the flow context', () => {
      const meta = vi.fn(() => ({ hint: 'x' }));
      const withSpy: FlowDefinition<Ctx> = {
        ...def,
        steps: [
          { id: 'email', kind: 'form', fields: [], maxAttempts: 1, meta },
        ],
      };

      toView(withSpy, active('email'));

      expect(meta).toHaveBeenCalledWith(CONTEXT);
    });
  });

  it('renders a completed flow as its result, without a step', () => {
    expect(toView(def, completed)).toStrictEqual({
      id: 'flow-1',
      type: 'recovery',
      expiresAt: '2026-12-08T12:15:00.000Z',
      state: 'completed',
      result: { kind: 'password-changed' },
    });
  });

  it('renders a failed flow with neither a step nor a result', () => {
    expect(toView(def, failed)).toStrictEqual({
      id: 'flow-1',
      type: 'recovery',
      expiresAt: '2026-12-08T12:15:00.000Z',
      state: 'failed',
    });
  });

  it.each([
    { name: 'active', state: active('email-code', 1) },
    { name: 'completed', state: completed },
    { name: 'failed', state: failed },
  ])(
    'never exposes the context or internal bookkeeping: $name (AC 11)',
    ({ state }) => {
      const view = toView(def, state);
      const json = JSON.stringify(view);

      expect(json).not.toContain(SECRET_HASH);
      expect(json).not.toContain('anna@example.com');
      for (const key of [
        'context',
        'version',
        'status',
        'attempts',
        'currentStepId',
        'failReason',
      ]) {
        expect(view).not.toHaveProperty(key);
      }
    },
  );

  it('produces a JSON-safe view with expiresAt as an ISO string (Q40)', () => {
    const view = toView(def, active('email-code'));

    expect(typeof view.expiresAt).toBe('string');
    expect(JSON.parse(JSON.stringify(view))).toStrictEqual(view);
  });

  it('has no context in its type either', () => {
    expectTypeOf<FlowView<Result>>().not.toHaveProperty('context');
  });

  it('throws for a flow awaiting completion (Q38)', () => {
    expect(() => toView(def, active(null))).toThrow(
      /flow-1.*awaiting completion/,
    );
  });

  it('throws when the current step is not part of the definition', () => {
    expect(() => toView(def, active('unknown-step'))).toThrow(/unknown-step/);
  });
});
