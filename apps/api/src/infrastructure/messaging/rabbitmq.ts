import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import amqp from 'amqplib';
import type { Channel, ChannelModel, ConsumeMessage } from 'amqplib';
import { ProcessInboundMessageUseCase } from '../../application/conversations/process-inbound.use-case.js';
import { EventBus, type DomainEvent } from '../../application/ports/event-bus.js';
import { InboundQueue, QueueUnavailableError, type InboundMessageJob } from '../../application/ports/inbound-queue.js';
import { decideDisposition, readAttempts } from '../../application/messaging/retry-policy.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';

export const INBOUND_EXCHANGE = 'atiendo.inbound';
export const INBOUND_DLX = 'atiendo.inbound.dlx';
export const INBOUND_QUEUE = 'atiendo.inbound.messages';
export const INBOUND_DLQ = 'atiendo.inbound.messages.dlq';
export const INBOUND_ROUTING_KEY = 'message';
export const EVENTS_EXCHANGE = 'atiendo.events';
export const EVENTS_QUEUE = 'atiendo.events.audit';

type QueueHandler = (message: ConsumeMessage, channel: Channel) => Promise<void>;

@Injectable()
export class RabbitConnection implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitConnection.name);
  private readonly consumers: { queue: string; handler: QueueHandler }[] = [];
  private connection: ChannelModel | null = null;
  private publishChannel: Channel | null = null;
  private closing = false;
  private connected = false;
  private failures = 0;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /** Register before the connection loop starts. One AMQP connection serves every consumer. */
  addConsumer(queue: string, handler: QueueHandler): void {
    this.consumers.push({ queue, handler });
  }

  async onModuleInit(): Promise<void> {
    if (!this.config.rabbitmqUrl) {
      this.logger.warn('RABBITMQ_URL vacío. El chat responde en el request, sin cola.');
      return;
    }
    void this.maintain();
  }

  async onModuleDestroy(): Promise<void> {
    this.closing = true;
    await this.connection?.close().catch(() => undefined);
    this.connected = false;
  }

  isConnected(): boolean {
    return this.connected;
  }

  async publish(exchange: string, routingKey: string, body: unknown, headers?: Record<string, unknown>): Promise<void> {
    const channel = await this.waitForChannel();
    channel.publish(exchange, routingKey, Buffer.from(JSON.stringify(body)), {
      persistent: true,
      contentType: 'application/json',
      headers,
    });
  }

  private async maintain(): Promise<void> {
    while (!this.closing) {
      try {
        await this.connect();
        this.failures = 0;
        await new Promise<void>((resolve) => {
          this.connection?.once('close', () => resolve());
          this.connection?.once('error', () => resolve());
        });
      } catch (error) {
        this.failures += 1;
        this.logger.warn(`RabbitMQ no disponible (intento ${this.failures}): ${errorText(error)}`);
      }
      this.connected = false;
      this.publishChannel = null;
      const previous = this.connection;
      this.connection = null;
      await previous?.close().catch(() => undefined);
      if (!this.closing) await sleep(Math.min(30_000, 2_000 * Math.max(this.failures, 1)));
    }
  }

  private async connect(): Promise<void> {
    const connection = await amqp.connect(this.config.rabbitmqUrl);
    this.connection = connection;
    const setup = await connection.createChannel();
    await this.assertTopology(setup);
    this.publishChannel = setup;
    const consumerChannel = await connection.createChannel();
    await consumerChannel.prefetch(1);
    for (const consumer of this.consumers) {
      await consumerChannel.consume(consumer.queue, (message) => {
        if (!message) return;
        void consumer.handler(message, consumerChannel).catch((error: unknown) => {
          this.logger.error(`Consumer failed: ${errorText(error)}`);
        });
      });
    }
    this.connected = true;
    this.logger.log(`RabbitMQ conectado (${this.consumers.length} consumidores, 1 conexión)`);
  }

  private async assertTopology(channel: Channel): Promise<void> {
    await channel.assertExchange(INBOUND_EXCHANGE, 'direct', { durable: true });
    await channel.assertExchange(INBOUND_DLX, 'direct', { durable: true });
    await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
    await channel.assertQueue(INBOUND_DLQ, { durable: true });
    await channel.bindQueue(INBOUND_DLQ, INBOUND_DLX, 'message.dead');
    await channel.assertQueue(INBOUND_QUEUE, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': INBOUND_DLX,
        'x-dead-letter-routing-key': 'message.dead',
      },
    });
    await channel.bindQueue(INBOUND_QUEUE, INBOUND_EXCHANGE, INBOUND_ROUTING_KEY);
    await channel.assertQueue(EVENTS_QUEUE, { durable: true });
    await channel.bindQueue(EVENTS_QUEUE, EVENTS_EXCHANGE, '#');
  }

  private async waitForChannel(): Promise<Channel> {
    const started = Date.now();
    while (Date.now() - started < 5000) {
      if (this.publishChannel) return this.publishChannel;
      await sleep(100);
    }
    throw new QueueUnavailableError();
  }

}

@Injectable()
export class RabbitInboundQueue extends InboundQueue {
  constructor(private readonly rabbit: RabbitConnection) {
    super();
  }

  async enqueue(job: InboundMessageJob): Promise<void> {
    await this.rabbit.publish(INBOUND_EXCHANGE, INBOUND_ROUTING_KEY, job, { 'x-attempts': 1 });
  }
}

@Injectable()
export class RabbitEventBus extends EventBus {
  private readonly logger = new Logger(RabbitEventBus.name);

  constructor(private readonly rabbit: RabbitConnection) {
    super();
  }

  async publish(event: DomainEvent): Promise<void> {
    try {
      await this.rabbit.publish(EVENTS_EXCHANGE, event.type, event);
    } catch (error) {
      this.logger.warn(`No se publicó ${event.type}: ${errorText(error)}`);
    }
  }
}

@Injectable()
export class InboundMessageConsumer {
  private readonly logger = new Logger(InboundMessageConsumer.name);

  constructor(
    rabbit: RabbitConnection,
    private readonly processor: ProcessInboundMessageUseCase,
  ) {
    rabbit.addConsumer(INBOUND_QUEUE, (message, channel) => this.handle(message, channel));
    rabbit.addConsumer(EVENTS_QUEUE, async (message, channel) => {
      this.logger.log(`Evento ${message.content.toString()}`);
      channel.ack(message);
    });
  }

  private async handle(message: ConsumeMessage, channel: Channel): Promise<void> {
    const attempts = readAttempts(message.properties.headers as Record<string, unknown> | undefined);
    let job: InboundMessageJob;
    try {
      job = JSON.parse(message.content.toString()) as InboundMessageJob;
      if (job.type !== 'inbound.message' || !job.conversationId || !job.messageId) {
        throw new Error('payload inválido');
      }
    } catch (error) {
      await this.deadLetter(channel, message.content.toString(), errorText(error), attempts);
      channel.ack(message);
      return;
    }

    try {
      const result = await this.processor.execute(job.conversationId, job.messageId);
      this.logger.log(
        `Mensaje ${job.messageId} ${result.skipped ? 'omitido' : `respondido (${result.tools.join(', ') || 'sin tools'})`}`,
      );
      channel.ack(message);
    } catch (error) {
      const disposition = decideDisposition(attempts);
      if (disposition === 'dead') {
        await this.deadLetter(channel, message.content.toString(), errorText(error), attempts);
        channel.ack(message);
        return;
      }
      await sleep(attempts * 400);
      channel.sendToQueue(INBOUND_QUEUE, message.content, {
        persistent: true,
        contentType: 'application/json',
        headers: { 'x-attempts': attempts + 1 },
      });
      channel.ack(message);
      this.logger.warn(`Reintento ${attempts + 1} para ${job.messageId}: ${errorText(error)}`);
    }
  }

  private async deadLetter(channel: Channel, original: string, error: string, attempts: number): Promise<void> {
    channel.sendToQueue(
      INBOUND_DLQ,
      Buffer.from(JSON.stringify({ original, error, attempts, deadAt: new Date().toISOString() })),
      { persistent: true, contentType: 'application/json' },
    );
    this.logger.error(`Mensaje a DLQ después de ${attempts} intentos: ${error}`);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
