import type { AppConfig } from '../config/env.js';
import { Llm } from '../../application/ports/llm.js';
import { FakeLlm } from './fake-llm.js';
import { OpenAiCompatibleLlm } from './openai-llm.js';

export function createLlm(config: AppConfig): Llm {
  if (config.llm.mode === 'openai') {
    return new OpenAiCompatibleLlm({
      apiKey: config.llm.apiKey,
      baseUrl: config.llm.baseUrl,
      model: config.llm.model,
    });
  }
  return new FakeLlm();
}
