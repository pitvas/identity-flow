import { z } from 'zod';

export const FieldDescriptorSchema = z.object({
  name: z.string(),
  type: z.enum(['email', 'password', 'text', 'otp', 'checkbox']),
  label: z.string(),
  required: z.boolean(),
  autocomplete: z.string().optional(),
  constraints: z
    .object({
      minLength: z.number().int().nonnegative().optional(),
      maxLength: z.number().int().nonnegative().optional(),
      pattern: z.string().optional(),
      format: z.literal('email').optional(),
    })
    .optional(),
});

export type FieldDescriptor = z.infer<typeof FieldDescriptorSchema>;
