import { FieldDescriptorSchema } from './field-descriptor';

const minimal = {
  name: 'email',
  type: 'email',
  label: 'Email',
  required: true,
};

describe('FieldDescriptorSchema', () => {
  it('accepts a minimal descriptor', () => {
    expect(FieldDescriptorSchema.parse(minimal)).toEqual(minimal);
  });

  it('accepts every optional part', () => {
    const full = {
      ...minimal,
      autocomplete: 'email',
      constraints: {
        minLength: 0,
        maxLength: 254,
        pattern: '.+@.+',
        format: 'email',
      },
    };

    expect(FieldDescriptorSchema.parse(full)).toEqual(full);
  });

  it.each(['email', 'password', 'text', 'otp', 'checkbox'])(
    'accepts the field type %s',
    (type) => {
      expect(
        FieldDescriptorSchema.safeParse({ ...minimal, type }).success,
      ).toBe(true);
    },
  );

  it('rejects an unknown field type', () => {
    expect(
      FieldDescriptorSchema.safeParse({ ...minimal, type: 'date' }).success,
    ).toBe(false);
  });

  it.each(['name', 'type', 'label', 'required'])(
    'rejects a descriptor without %s',
    (key) => {
      const withoutKey: Record<string, unknown> = { ...minimal };
      delete withoutKey[key];

      expect(FieldDescriptorSchema.safeParse(withoutKey).success).toBe(false);
    },
  );

  it.each([
    { name: 'a negative minLength', constraints: { minLength: -1 } },
    { name: 'a fractional maxLength', constraints: { maxLength: 1.5 } },
    { name: 'a format other than email', constraints: { format: 'url' } },
  ])('rejects $name', ({ constraints }) => {
    expect(
      FieldDescriptorSchema.safeParse({ ...minimal, constraints }).success,
    ).toBe(false);
  });

  it('strips unknown keys instead of passing them to the client', () => {
    const parsed = FieldDescriptorSchema.parse({ ...minimal, secret: 'x' });

    expect(parsed).not.toHaveProperty('secret');
  });
});
