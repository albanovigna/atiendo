import { Injectable } from '@nestjs/common';
import { Conversation, Message } from '../../domain/conversation/conversation.js';
import { Customer } from '../../domain/identity/customer.js';
import type { Channel } from '../../domain/identity/customer.js';
import { Clock } from '../ports/clock.js';
import { IdGenerator } from '../ports/id-generator.js';
import { InboundQueue, QueueUnavailableError } from '../ports/inbound-queue.js';
import {
  BusinessRepository,
  ConversationRepository,
  CustomerRepository,
  type ConversationSummary,
} from '../ports/repositories.js';

export type PublicMessage = {
  id: string;
  role: 'customer' | 'assistant' | 'tool';
  content: string;
  internal: boolean;
  toolName: string | null;
  position: number;
  createdAt: string;
};

export type ConversationDetail = {
  id: string;
  businessId: string;
  businessName: string;
  customerId: string;
  customerName: string;
  channel: string;
  status: string;
  messages: PublicMessage[];
};

@Injectable()
export class StartConversationUseCase {
  constructor(
    private readonly businesses: BusinessRepository,
    private readonly customers: CustomerRepository,
    private readonly conversations: ConversationRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: { slug: string; customerName: string; channel?: Channel; externalId?: string | null; phone?: string | null }): Promise<ConversationDetail> {
    const business = await this.businesses.findBySlug(input.slug);
    if (!business) throw new Error('business_not_found');
    const now = this.clock.now();
    const channel = input.channel ?? 'web';
    const existing = input.externalId
      ? await this.customers.findByExternal(business.id, channel, input.externalId)
      : null;
    const customer =
      existing ??
      Customer.create({
        id: this.ids.next(),
        businessId: business.id,
        name: input.customerName,
        phone: input.phone ?? null,
        email: null,
        channel,
        externalId: input.externalId ?? null,
        createdAt: now,
      });
    if (!existing) await this.customers.create(customer);

    const conversation = Conversation.create({
      id: this.ids.next(),
      businessId: business.id,
      customerId: customer.id,
      channel,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    });
    await this.conversations.create(conversation);
    const welcome = Message.create({
      id: this.ids.next(),
      conversationId: conversation.id,
      role: 'assistant',
      content: `Hola ${customer.name}, soy el asistente de ${business.name}. Puedo decirte precios y stock, armarte un pedido o reservarte un turno en el taller. ¿Qué necesitás?`,
      internal: false,
      toolName: null,
      toolCallId: null,
      toolCalls: null,
      position: 1,
      createdAt: now,
    });
    await this.conversations.appendMessage(welcome);
    return this.detail(conversation.id);
  }

  private async detail(id: string): Promise<ConversationDetail> {
    const loaded = await new GetConversationUseCase(this.businesses, this.customers, this.conversations).execute(id);
    if (!loaded) throw new Error('conversation_not_found');
    return loaded;
  }
}

@Injectable()
export class GetConversationUseCase {
  constructor(
    private readonly businesses: BusinessRepository,
    private readonly customers: CustomerRepository,
    private readonly conversations: ConversationRepository,
  ) {}

  async execute(id: string, options?: { includeInternal?: boolean }): Promise<ConversationDetail | null> {
    const conversation = await this.conversations.findById(id);
    if (!conversation) return null;
    const [business, customer, messages] = await Promise.all([
      this.businesses.findById(conversation.businessId),
      this.customers.findById(conversation.customerId),
      this.conversations.listMessages(conversation.id),
    ]);
    if (!business || !customer) return null;
    const visible = options?.includeInternal ? messages : messages.filter((message) => !message.internal);
    return {
      id: conversation.id,
      businessId: business.id,
      businessName: business.name,
      customerId: customer.id,
      customerName: customer.name,
      channel: conversation.channel,
      status: conversation.status,
      messages: visible.map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        internal: message.internal,
        toolName: message.toolName,
        position: message.position,
        createdAt: message.createdAt.toISOString(),
      })),
    };
  }
}

@Injectable()
export class ListConversationsUseCase {
  constructor(private readonly conversations: ConversationRepository) {}

  execute(businessId: string): Promise<ConversationSummary[]> {
    return this.conversations.listForBusiness(businessId);
  }
}

@Injectable()
export class ReceiveCustomerMessageUseCase {
  constructor(
    private readonly conversations: ConversationRepository,
    private readonly queue: InboundQueue,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    conversationId: string,
    content: string,
  ): Promise<{ accepted: boolean; reason?: string; queued?: boolean; messageId?: string }> {
    const conversation = await this.conversations.findById(conversationId);
    if (!conversation) throw new Error('conversation_not_found');
    if (conversation.status === 'closed') {
      return { accepted: false, reason: 'La conversación está cerrada.' };
    }
    const now = this.clock.now();
    const message = Message.create({
      id: this.ids.next(),
      conversationId,
      role: 'customer',
      content: content.trim(),
      internal: false,
      toolName: null,
      toolCallId: null,
      toolCalls: null,
      position: await this.conversations.nextPosition(conversationId),
      createdAt: now,
    });
    await this.conversations.appendMessage(message);
    conversation.touch(now);
    await this.conversations.save(conversation);
    if (!conversation.acceptsAgent()) {
      return { accepted: true, reason: 'handed_off' };
    }
    try {
      await this.queue.enqueue({
        type: 'inbound.message',
        conversationId,
        messageId: message.id,
      });
    } catch (error) {
      if (error instanceof QueueUnavailableError) {
        return { accepted: true, queued: false, messageId: message.id };
      }
      await this.conversations.deleteMessage(message.id);
      throw error;
    }
    return { accepted: true, queued: true, messageId: message.id };
  }
}

@Injectable()
export class PostOwnerMessageUseCase {
  constructor(
    private readonly conversations: ConversationRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(conversationId: string, content: string): Promise<void> {
    const conversation = await this.conversations.findById(conversationId);
    if (!conversation) throw new Error('conversation_not_found');
    const now = this.clock.now();
    const message = Message.create({
      id: this.ids.next(),
      conversationId,
      role: 'assistant',
      content: content.trim(),
      internal: false,
      toolName: null,
      toolCallId: null,
      toolCalls: null,
      position: await this.conversations.nextPosition(conversationId),
      createdAt: now,
    });
    await this.conversations.appendMessage(message);
    if (conversation.status === 'open') conversation.handoff(now);
    else conversation.touch(now);
    await this.conversations.save(conversation);
  }
}
