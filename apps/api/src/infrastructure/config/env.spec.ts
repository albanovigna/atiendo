import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

const databaseUrl = 'postgresql://atiendo@localhost:5432/atiendo';

describe('loadConfig', () => {
  it('keeps a local demo owner key outside production', () => {
    const config = loadConfig({ NODE_ENV: 'development', DATABASE_URL: databaseUrl });
    expect(config.ownerApiKey).toBe('demo-owner-key');
    expect(config.llm.mode).toBe('fake');
    expect(config.rabbitmqUrl).toContain('localhost');
  });

  it('refuses to boot in production without a real owner key', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL: databaseUrl, OWNER_API_KEY: 'demo-owner-key' })).toThrow(
      /OWNER_API_KEY/,
    );
  });

  it('accepts an explicit production owner key and an empty broker URL', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      DATABASE_URL: databaseUrl,
      OWNER_API_KEY: 'a-real-owner-secret',
      RABBITMQ_URL: '',
      LLM_API_KEY: '',
    });
    expect(config.ownerApiKey).toBe('a-real-owner-secret');
    expect(config.rabbitmqUrl).toBe('');
    expect(config.llm.mode).toBe('fake');
  });
});
