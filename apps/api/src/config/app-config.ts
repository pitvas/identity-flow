import z from 'zod';

const LOG_LEVELS = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
] as const;

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['production', 'development', 'testing'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    WEB_DIST_DIR: z.string().optional(),
  })
  .transform(
    (env) =>
      ({
        nodeEnv: env.NODE_ENV,
        http: { port: env.PORT, webDistDir: env.WEB_DIST_DIR },
        mongodb: { uri: env.MONGODB_URI },
        log: { level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' },
      }) as const,
  );

export type AppConfig = z.infer<typeof envSchema>;
export const APP_CONFIG = Symbol('APP_CONFIG');

export interface ConfigIssue {
  readonly variable: string;
  readonly message: string;
}

export class InvalidConfigError extends Error {
  override name = 'InvalidConfigError';

  constructor(readonly issues: readonly ConfigIssue[]) {
    super(
      `Invalid environment variables: ${issues.map((i) => i.variable).join(', ')}`,
    );
  }
}

export function parseConfig(
  env: Record<string, string | undefined>,
): AppConfig {
  const result = envSchema.safeParse(env);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      variable: issue.path.join('.'),
      message: issue.message,
    }));

    throw new InvalidConfigError(errors);
  }

  return result.data;
}

export function loadConfig(): AppConfig {
  return parseConfig(process.env);
}
