import { Injectable } from '@nestjs/common';
import type { Conversation, Message } from '../../domain/conversation/conversation.js';
import type { ToolCall } from '../../domain/conversation/conversation.js';
import type { Business } from '../../domain/identity/business.js';
import type { Customer } from '../../domain/identity/customer.js';
import { Llm } from '../ports/llm.js';
import type { LlmMessage } from '../ports/llm.js';
import { agentTools } from './tool-catalog.js';
import { buildSystemPrompt } from './system-prompt.js';
import { ToolExecutor } from './tool-executor.js';

const MAX_STEPS = 4;

export type AgentTrace =
  | { kind: 'call'; toolCalls: ToolCall[] }
  | { kind: 'result'; name: string; toolCallId: string; content: string };

export type AgentRunResult = {
  text: string;
  toolsUsed: string[];
  trace: AgentTrace[];
};

@Injectable()
export class AgentOrchestrator {
  constructor(
    private readonly llm: Llm,
    private readonly tools: ToolExecutor,
  ) {}

  async run(input: {
    business: Business;
    customer: Customer;
    conversation: Conversation;
    history: Message[];
    sourceMessageId: string;
  }): Promise<AgentRunResult> {
    const messages: LlmMessage[] = [
      { role: 'system', content: buildSystemPrompt(input.business) },
      ...input.history.map((message) => this.toLlm(message)),
    ];
    const trace: AgentTrace[] = [];
    const toolsUsed: string[] = [];

    for (let step = 0; step < MAX_STEPS; step += 1) {
      const response = await this.llm.complete({ messages, tools: agentTools });
      if (response.toolCalls.length === 0) {
        return {
          text: response.text?.trim() || 'Perdón, me quedé sin respuesta. ¿Me lo repetís?',
          toolsUsed,
          trace,
        };
      }

      trace.push({ kind: 'call', toolCalls: response.toolCalls });
      messages.push({
        role: 'assistant',
        content: response.text ?? '',
        toolCalls: response.toolCalls,
      });

      for (const call of response.toolCalls) {
        toolsUsed.push(call.name);
        const result = await this.tools.execute(call.name, call.arguments, {
          businessId: input.business.id,
          customerId: input.customer.id,
          customerName: input.customer.name,
          conversationId: input.conversation.id,
          sourceMessageId: input.sourceMessageId,
        });
        const content = JSON.stringify(result);
        trace.push({ kind: 'result', name: call.name, toolCallId: call.id, content });
        messages.push({
          role: 'tool',
          name: call.name,
          toolCallId: call.id,
          content,
        });
      }
    }

    return {
      text: 'Se me complicó cerrar eso. ¿Me lo pedís de nuevo o te paso con alguien del local?',
      toolsUsed,
      trace,
    };
  }

  private toLlm(message: Message): LlmMessage {
    if (message.role === 'customer') return { role: 'user', content: message.content };
    if (message.role === 'tool') {
      return {
        role: 'tool',
        content: message.content,
        name: message.toolName ?? undefined,
        toolCallId: message.toolCallId ?? undefined,
      };
    }
    return {
      role: 'assistant',
      content: message.content.trim(),
      toolCalls: message.toolCalls ?? undefined,
    };
  }
}
