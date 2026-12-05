export type InboundMessageJob = {
  type: 'inbound.message';
  conversationId: string;
  messageId: string;
};

export class QueueUnavailableError extends Error {
  constructor() {
    super('La cola de mensajes no está disponible.');
    this.name = 'QueueUnavailableError';
  }
}

export abstract class InboundQueue {
  abstract enqueue(job: InboundMessageJob): Promise<void>;
}
