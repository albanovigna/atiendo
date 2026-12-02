export type LlmRole = 'system' | 'user' | 'assistant' | 'tool';

export type LlmToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export type LlmMessage = {
  role: LlmRole;
  content: string;
  toolCallId?: string;
  name?: string;
  toolCalls?: LlmToolCall[];
};

export type LlmToolDefinition = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type LlmRequest = {
  messages: LlmMessage[];
  tools: LlmToolDefinition[];
};

export type LlmResponse = {
  text: string | null;
  toolCalls: LlmToolCall[];
};

export abstract class Llm {
  abstract readonly mode: 'fake' | 'openai';
  abstract complete(request: LlmRequest): Promise<LlmResponse>;
}
