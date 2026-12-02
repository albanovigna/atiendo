import { Injectable } from '@nestjs/common';
import { Message } from '../../domain/conversation/conversation.js';
import { AgentOrchestrator } from '../agent/agent-orchestrator.js';
import { Clock } from '../ports/clock.js';
import { IdGenerator } from '../ports/id-generator.js';
import { BusinessRepository, ConversationRepository, CustomerRepository } from '../ports/repositories.js';

@Injectable()
export class ProcessInboundMessageUseCase {
  constructor(
    private readonly conversations: ConversationRepository,
    private readonly businesses: BusinessRepository,
    private readonly customers: CustomerRepository,
    private readonly agent: AgentOrchestrator,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(conversationId: string, messageId: string): Promise<{ skipped: boolean; tools: string[] }> {
    const conversation = await this.conversations.findById(conversationId);
    if (!conversation || !conversation.acceptsAgent()) return { skipped: true, tools: [] };
    const history = await this.conversations.listMessages(conversationId);
    const target = history.find((message) => message.id === messageId);
    if (!target || target.role !== 'customer') return { skipped: true, tools: [] };
    const alreadyReplied = history.some(
      (message) => message.role === 'assistant' && !message.internal && message.position > target.position,
    );
    if (alreadyReplied) return { skipped: true, tools: [] };

    const [business, customer] = await Promise.all([
      this.businesses.findById(conversation.businessId),
      this.customers.findById(conversation.customerId),
    ]);
    if (!business || !customer) return { skipped: true, tools: [] };

    const result = await this.agent.run({
      business,
      customer,
      conversation,
      history,
      sourceMessageId: messageId,
    });

    let position = await this.conversations.nextPosition(conversationId);
    const base = this.clock.now();
    for (const trace of result.trace) {
      if (trace.kind === 'call') {
        await this.conversations.appendMessage(
          Message.create({
            id: this.ids.next(),
            conversationId,
            role: 'assistant',
            content: 'Consulta interna',
            internal: true,
            toolName: null,
            toolCallId: null,
            toolCalls: trace.toolCalls,
            position,
            createdAt: new Date(base.getTime() + position),
          }),
        );
      } else {
        await this.conversations.appendMessage(
          Message.create({
            id: this.ids.next(),
            conversationId,
            role: 'tool',
            content: trace.content,
            internal: true,
            toolName: trace.name,
            toolCallId: trace.toolCallId,
            toolCalls: null,
            position,
            createdAt: new Date(base.getTime() + position),
          }),
        );
      }
      position += 1;
    }

    const reply = Message.create({
      id: this.ids.next(),
      conversationId,
      role: 'assistant',
      content: result.text,
      internal: false,
      toolName: null,
      toolCallId: null,
      toolCalls: null,
      position,
      createdAt: new Date(base.getTime() + position),
    });
    await this.conversations.appendMessage(reply);
    const fresh = await this.conversations.findById(conversationId);
    if (fresh) {
      fresh.touch(reply.createdAt);
      await this.conversations.save(fresh);
    }
    return { skipped: false, tools: result.toolsUsed };
  }
}
