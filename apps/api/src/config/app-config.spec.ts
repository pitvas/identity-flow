import { InvalidConfigError, parseConfig } from './app-config';

type Env = Parameters<typeof parseConfig>[0];

// The smallest valid environment: every key here is a required variable.
const VALID = { MONGODB_URI: 'mongodb://localhost:27017/identity-flow' };

/** Runs parseConfig on an invalid environment and returns the error it throws. */
function configErrorOf(env: Env): InvalidConfigError {
  try {
    parseConfig(env);
  } catch (error) {
    if (error instanceof InvalidConfigError) return error;
    throw error;
  }
  return expect.unreachable('parseConfig accepted an invalid environment');
}

const invalidVariables = (env: Env) =>
  configErrorOf(env).issues.map((issue) => issue.variable);

describe('parseConfig', () => {
  it('parses a valid environment', () => {
    const config = parseConfig({
      NODE_ENV: 'production',
      PORT: '3300',
      MONGODB_URI: 'mongodb+srv://cluster.example.com/identity-flow',
      LOG_LEVEL: 'warn',
      WEB_DIST_DIR: '/app/web',
    });

    expect(config).toEqual({
      nodeEnv: 'production',
      http: { port: 3300, webDistDir: '/app/web' },
      mongodb: { uri: 'mongodb+srv://cluster.example.com/identity-flow' },
      log: { level: 'warn', pretty: false },
    });
  });

  it('applies defaults for NODE_ENV, PORT and LOG_LEVEL', () => {
    expect(parseConfig(VALID)).toEqual({
      nodeEnv: 'development',
      http: { port: 3000, webDistDir: undefined },
      mongodb: { uri: VALID.MONGODB_URI },
      log: { level: 'info', pretty: true },
    });
  });

  it.each(Object.keys(VALID))('names %s when it is missing', (variable) => {
    const error = configErrorOf({ ...VALID, [variable]: undefined });

    expect(error.issues.map((issue) => issue.variable)).toEqual([variable]);
    expect(error.message).toBe(`Invalid environment variables: ${variable}`);
  });

  it.each(['abc', '', '0', '65536', '3000.5'])('rejects PORT=%s', (port) => {
    expect(invalidVariables({ ...VALID, PORT: port })).toEqual(['PORT']);
  });

  it('names every invalid variable at once', () => {
    const variables = invalidVariables({ PORT: 'abc', LOG_LEVEL: 'loud' });

    expect(variables.sort()).toEqual(['LOG_LEVEL', 'MONGODB_URI', 'PORT']);
  });

  it('never includes the value of MONGODB_URI in the error', () => {
    const error = configErrorOf({
      MONGODB_URI: 'postgres://admin:s3cret@db.example.com/identity-flow',
    });

    expect(error.issues.map((issue) => issue.variable)).toEqual([
      'MONGODB_URI',
    ]);
    expect(error.message).not.toContain('s3cret');
    expect(JSON.stringify(error.issues)).not.toContain('s3cret');
  });
});
