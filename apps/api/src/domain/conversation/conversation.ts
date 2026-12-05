import { DomainError } from '../shared/domain-error.js';
import type { Channel } from '../identity/customer.js';

export type ConversationStatus = 'open' | 'handed_off' | 'closed';
export type MessageRole = 'customer' | 'assistant' | 'tool';

export type ToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export type MessageProps = {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  internal: boolean;
  toolName: string | null;
  toolCallId: string | null;
  toolCalls: ToolCall[] | null;
  position: number;
  createdAt: Date;
};

export class Message {
  private constructor(private readonly props: MessageProps) {}

  static create(props: MessageProps): Message {
    if (!props.content.trim() && !(props.toolCalls && props.toolCalls.length > 0)) {
      throw new DomainError('empty_message', 'El mensaje está vacío.');
    }
    return new Message(props);
  }

  static rehydrate(props: MessageProps): Message {
    return new Message(props);
  }

  get id(): string {
    return this.props.id;
  }

  get role(): MessageRole {
    return this.props.role;
  }

  get content(): string {
    return this.props.content;
  }

  get internal(): boolean {
    return this.props.internal;
  }

  get position(): number {
    return this.props.position;
  }

  get toolName(): string | null {
    return this.props.toolName;
  }

  get toolCallId(): string | null {
    return this.props.toolCallId;
  }

  get toolCalls(): ToolCall[] | null {
    return this.props.toolCalls;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get conversationId(): string {
    return this.props.conversationId;
  }

  toProps(): MessageProps {
    return { ...this.props, toolCalls: this.props.toolCalls ? this.props.toolCalls.map((call) => ({ ...call })) : null };
  }
}

export type ConversationProps = {
  id: string;
  businessId: string;
  customerId: string;
  channel: Channel;
  status: ConversationStatus;
  createdAt: Date;
  updatedAt: Date;
};

export class Conversation {
  private constructor(private props: ConversationProps) {}

  static create(props: ConversationProps): Conversation {
    return new Conversation(props);
  }

  static rehydrate(props: ConversationProps): Conversation {
    return new Conversation(props);
  }

  get id(): string {
    return this.props.id;
  }

  get businessId(): string {
    return this.props.businessId;
  }

  get customerId(): string {
    return this.props.customerId;
  }

  get channel(): Channel {
    return this.props.channel;
  }

  get status(): ConversationStatus {
    return this.props.status;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  acceptsAgent(): boolean {
    return this.props.status === 'open';
  }

  handoff(now: Date): void {
    if (this.props.status === 'closed') {
      throw new DomainError('conversation_closed', 'La conversación está cerrada.');
    }
    this.props.status = 'handed_off';
    this.props.updatedAt = now;
  }

  touch(now: Date): void {
    this.props.updatedAt = now;
  }

  toProps(): ConversationProps {
    return { ...this.props };
  }
}
