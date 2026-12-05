import { Body, Controller, Get, Inject, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { parseWhatsAppWebhook, readVerifyChallenge } from '../../application/channels/whatsapp-parser.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';

/**
 * Skeleton for the Meta WhatsApp Cloud API.
 *
 * GET verifies the webhook (hub.challenge) when WHATSAPP_VERIFY_TOKEN matches.
 * POST parses inbound text messages and acknowledges them with 200, which Meta requires.
 * It does not enqueue them and it does not send replies. Wiring a test number is documented
 * in the README. Set WHATSAPP_ENABLED=true only after Phase 3 connects the outbound send.
 */
@Controller('webhooks/whatsapp')
export class WhatsAppController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get()
  verify(@Query() query: Record<string, unknown>, @Res() response: Response): void {
    const challenge = readVerifyChallenge(query, this.config.whatsapp.verifyToken);
    if (!challenge) {
      response.status(403).send('Forbidden');
      return;
    }
    response.status(200).send(challenge);
  }

  @Post()
  receive(@Body() body: unknown) {
    const messages = parseWhatsAppWebhook(body);
    return {
      received: messages.length,
      enabled: this.config.whatsapp.enabled,
      status: this.config.whatsapp.enabled
        ? 'parsed_only'
        : 'stub',
      note: 'El canal de WhatsApp todavía no responde. Los mensajes se reconocen y se descartan.',
    };
  }
}
