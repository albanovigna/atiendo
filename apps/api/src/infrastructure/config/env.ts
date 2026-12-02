import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.string().min(1),
  RABBITMQ_URL: z.string().default('amqp://guest:guest@localhost:5672'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  OWNER_API_KEY: z.string().min(8).default('demo-owner-key'),
  DEMO_BUSINESS_SLUG: z.string().default('bicicleteria-sur'),
  LLM_PROVIDER: z.enum(['auto', 'fake', 'openai']).default('auto'),
  LLM_API_KEY: z.string().optional().default(''),
  LLM_BASE_URL: z.string().default('https://api.openai.com/v1'),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  WHATSAPP_ENABLED: z.enum(['true', 'false']).default('false'),
  WHATSAPP_VERIFY_TOKEN: z.string().optional().default(''),
  WHATSAPP_APP_SECRET: z.string().optional().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
});

export type AppConfig = {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  rabbitmqUrl: string;
  corsOrigin: string;
  ownerApiKey: string;
  demoBusinessSlug: string;
  llm: {
    mode: 'fake' | 'openai';
    apiKey: string;
    baseUrl: string;
    model: string;
  };
  whatsapp: {
    enabled: boolean;
    verifyToken: string;
    appSecret: string;
    phoneNumberId: string;
    accessToken: string;
  };
};

export const APP_CONFIG = Symbol('APP_CONFIG');

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.parse(env);
  const hasKey = parsed.LLM_API_KEY.trim().length > 0;
  let mode: 'fake' | 'openai';
  if (parsed.LLM_PROVIDER === 'fake') mode = 'fake';
  else if (parsed.LLM_PROVIDER === 'openai') {
    if (!hasKey) throw new Error('LLM_PROVIDER=openai requires LLM_API_KEY.');
    mode = 'openai';
  } else {
    mode = hasKey ? 'openai' : 'fake';
  }

  return {
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    databaseUrl: parsed.DATABASE_URL,
    rabbitmqUrl: parsed.RABBITMQ_URL,
    corsOrigin: parsed.CORS_ORIGIN,
    ownerApiKey: parsed.OWNER_API_KEY,
    demoBusinessSlug: parsed.DEMO_BUSINESS_SLUG,
    llm: {
      mode,
      apiKey: parsed.LLM_API_KEY.trim(),
      baseUrl: parsed.LLM_BASE_URL,
      model: parsed.LLM_MODEL,
    },
    whatsapp: {
      enabled: parsed.WHATSAPP_ENABLED === 'true',
      verifyToken: parsed.WHATSAPP_VERIFY_TOKEN ?? '',
      appSecret: parsed.WHATSAPP_APP_SECRET ?? '',
      phoneNumberId: parsed.WHATSAPP_PHONE_NUMBER_ID ?? '',
      accessToken: parsed.WHATSAPP_ACCESS_TOKEN ?? '',
    },
  };
}
