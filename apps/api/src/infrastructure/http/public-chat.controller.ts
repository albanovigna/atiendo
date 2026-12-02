import { Body, Controller, Get, Inject, Logger, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import {
  GetConversationUseCase,
  ReceiveCustomerMessageUseCase,
  StartConversationUseCase,
} from '../../application/conversations/conversation.use-cases.js';
import { ProcessInboundMessageUseCase } from '../../application/conversations/process-inbound.use-case.js';
import { BusinessRepository } from '../../application/ports/repositories.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';

const startSchema = z.object({
  customerName: z.string().trim().min(2, 'Decime tu nombre.').max(80),
});

const messageSchema = z.object({
  content: z.string().trim().min(1, 'El mensaje está vacío.').max(2000),
});

@Controller('public')
export class PublicChatController {
  private readonly logger = new Logger(PublicChatController.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly businesses: BusinessRepository,
    private readonly start: StartConversationUseCase,
    private readonly conversation: GetConversationUseCase,
    private readonly receive: ReceiveCustomerMessageUseCase,
    private readonly processor: ProcessInboundMessageUseCase,
  ) {}

  @Get('businesses/:slug')
  async business(@Param('slug') slug: string) {
    const found = await this.businesses.findBySlug(slug);
    if (!found) throw new Error('business_not_found');
    return {
      slug: found.slug,
      name: found.name,
      description: found.description,
      city: found.city,
      address: found.address,
      demo: found.slug === this.config.demoBusinessSlug,
    };
  }

  @Post('businesses/:slug/conversations')
  startConversation(@Param('slug') slug: string, @Body() body: unknown) {
    const input = startSchema.parse(body);
    return this.start.execute({ slug, customerName: input.customerName, channel: 'web' });
  }

  @Get('conversations/:id')
  async getConversation(@Param('id') id: string) {
    const conversation = await this.conversation.execute(id);
    if (!conversation) throw new Error('conversation_not_found');
    return conversation;
  }

  @Post('conversations/:id/messages')
  async postMessage(@Param('id') id: string, @Body() body: unknown) {
    const input = messageSchema.parse(body);
    const result = await this.receive.execute(id, input.content);
    if (result.queued === false && result.messageId) {
      this.logger.warn(`RabbitMQ no disponible. Proceso ${result.messageId} en el request.`);
      await this.processor.execute(id, result.messageId);
    }
    const conversation = await this.conversation.execute(id);
    return { ...result, conversation };
  }
}
