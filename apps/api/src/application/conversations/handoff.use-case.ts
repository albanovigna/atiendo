import { Injectable } from '@nestjs/common';
import { Clock } from '../ports/clock.js';
import { EventBus } from '../ports/event-bus.js';
import { ConversationRepository } from '../ports/repositories.js';

@Injectable()
export class HandoffConversationUseCase {
  constructor(
    private readonly conversations: ConversationRepository,
    private readonly events: EventBus,
    private readonly clock: Clock,
  ) {}

  async execute(conversationId: string, reason: string): Promise<{ status: 'handed_off' }> {
    const conversation = await this.conversations.findById(conversationId);
    if (!conversation) throw new Error('conversation_not_found');
    if (conversation.status !== 'handed_off') {
      conversation.handoff(this.clock.now());
      await this.conversations.save(conversation);
      await this.events.publish({
        type: 'conversation.handed_off',
        occurredAt: this.clock.now().toISOString(),
        payload: { conversationId, businessId: conversation.businessId, reason },
      });
    }
    return { status: 'handed_off' };
  }
}
