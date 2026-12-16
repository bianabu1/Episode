import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/index.ts';

describe('loadConfig', () => {
  it('applies defaults when the environment is empty', () => {
    const config = loadConfig({});
    expect(config.API_PORT).toBe(3000);
    expect(config.API_HOST).toBe('127.0.0.1');
    expect(config.LOG_LEVEL).toBe('info');
    expect(config.SESSION_TTL_HOURS).toBe(12);
  });

  it('coerces a numeric port from a string', () => {
    expect(loadConfig({ API_PORT: '4100' }).API_PORT).toBe(4100);
  });

  it('defaults request and shutdown timeouts and rejects a timeout below the floor', () => {
    const config = loadConfig({});
    expect(config.REQUEST_TIMEOUT_MS).toBe(30000);
    expect(config.SHUTDOWN_TIMEOUT_MS).toBe(10000);
    expect(() => loadConfig({ REQUEST_TIMEOUT_MS: '10' })).toThrow(/REQUEST_TIMEOUT_MS/);
  });

  it('rejects an out-of-range port, naming the variable only', () => {
    expect(() => loadConfig({ API_PORT: '70000' })).toThrow(ConfigError);
    expect(() => loadConfig({ API_PORT: '70000' })).toThrow(/API_PORT/);
  });

  it('never echoes a rejected secret value in the error message', () => {
    try {
      loadConfig({ DATABASE_URL: 'not-a-url-but-contains-hunter2' });
      expect.fail('expected a ConfigError');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      expect((error as Error).message).toMatch(/DATABASE_URL/);
      expect((error as Error).message).not.toContain('hunter2');
    }
  });

  it('rejects an unknown log level', () => {
    expect(() => loadConfig({ LOG_LEVEL: 'verbose' })).toThrow(/LOG_LEVEL/);
  });
});
