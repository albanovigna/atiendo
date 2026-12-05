import { Controller, Get, Inject } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { RabbitConnection } from '../messaging/rabbitmq.js';
import { PrismaService } from '../persistence/prisma.service.js';

@Controller()
export class HealthController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
    private readonly rabbit: RabbitConnection,
  ) {}

  @Get('health')
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    const rabbit = this.rabbit.isConnected() ? 'up' : 'down';
    return {
      status: 'ok',
      rabbit,
      llm: this.config.llm.mode,
      model: this.config.llm.mode === 'openai' ? this.config.llm.model : 'fake',
    };
  }
}
