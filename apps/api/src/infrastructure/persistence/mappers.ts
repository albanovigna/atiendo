import { AppointmentSlot } from '../../domain/scheduling/appointment.js';
import { Business } from '../../domain/identity/business.js';
import { Conversation, Message } from '../../domain/conversation/conversation.js';
import type { ToolCall } from '../../domain/conversation/conversation.js';
import { Customer } from '../../domain/identity/customer.js';
import { Product } from '../../domain/catalog/product.js';
import type { AppointmentView, OrderView } from '../../application/ports/repositories.js';
import type { Prisma } from '../../generated/prisma/client.js';

type BusinessRow = {
  id: string;
  name: string;
  slug: string;
  description: string;
  city: string;
  address: string;
  timezone: string;
};

type ProductRow = {
  id: string;
  businessId: string;
  name: string;
  description: string;
  sku: string;
  priceAmount: number;
  currency: string;
  stock: number;
  active: boolean;
};

type CustomerRow = {
  id: string;
  businessId: string;
  name: string;
  phone: string | null;
  email: string | null;
  channel: 'web' | 'whatsapp';
  externalId: string | null;
  createdAt: Date;
};

type ConversationRow = {
  id: string;
  businessId: string;
  customerId: string;
  channel: 'web' | 'whatsapp';
  status: 'open' | 'handed_off' | 'closed';
  createdAt: Date;
  updatedAt: Date;
};

type MessageRow = {
  id: string;
  conversationId: string;
  role: 'customer' | 'assistant' | 'tool';
  content: string;
  internal: boolean;
  toolName: string | null;
  toolCallId: string | null;
  toolCalls: Prisma.JsonValue | null;
  position: number;
  createdAt: Date;
};

export function toBusiness(row: BusinessRow): Business {
  return Business.rehydrate(row);
}

export function toProduct(row: ProductRow): Product {
  return Product.rehydrate(row);
}

export function toCustomer(row: CustomerRow): Customer {
  return Customer.rehydrate(row);
}

export function toConversation(row: ConversationRow): Conversation {
  return Conversation.rehydrate(row);
}

export function toMessage(row: MessageRow): Message {
  return Message.rehydrate({
    ...row,
    toolCalls: readToolCalls(row.toolCalls),
  });
}

export function toSlot(row: {
  id: string;
  businessId: string;
  serviceName: string;
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  bookedCount: number;
}): AppointmentSlot {
  return AppointmentSlot.rehydrate(row);
}

export function readToolCalls(value: Prisma.JsonValue | null): ToolCall[] | null {
  if (!Array.isArray(value)) return null;
  const calls: ToolCall[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (typeof record.id !== 'string' || typeof record.name !== 'string') continue;
    const args = record.arguments;
    if (!args || typeof args !== 'object' || Array.isArray(args)) continue;
    calls.push({ id: record.id, name: record.name, arguments: args as Record<string, unknown> });
  }
  return calls.length > 0 ? calls : null;
}

type OrderRow = {
  id: string;
  businessId: string;
  customerId: string;
  conversationId: string | null;
  status: 'pending' | 'confirmed' | 'cancelled';
  currency: string;
  notes: string | null;
  createdAt: Date;
  customer: { name: string };
  items: {
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    unitPriceAmount: number;
  }[];
};

export function toOrderView(row: OrderRow): OrderView {
  return {
    id: row.id,
    businessId: row.businessId,
    customerId: row.customerId,
    customerName: row.customer.name,
    conversationId: row.conversationId,
    status: row.status,
    currency: row.currency,
    notes: row.notes,
    createdAt: row.createdAt,
    totalAmount: row.items.reduce((sum, item) => sum + item.quantity * item.unitPriceAmount, 0),
    items: row.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      quantity: item.quantity,
      unitPriceAmount: item.unitPriceAmount,
    })),
  };
}

type AppointmentRow = {
  id: string;
  businessId: string;
  customerId: string;
  conversationId: string | null;
  slotId: string;
  serviceName: string;
  startsAt: Date;
  endsAt: Date;
  status: 'booked' | 'cancelled';
  notes: string | null;
  createdAt: Date;
  customer: { name: string };
};

export function toAppointmentView(row: AppointmentRow): AppointmentView {
  return {
    id: row.id,
    businessId: row.businessId,
    customerId: row.customerId,
    customerName: row.customer.name,
    conversationId: row.conversationId,
    slotId: row.slotId,
    serviceName: row.serviceName,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: row.status,
    notes: row.notes,
    createdAt: row.createdAt,
  };
}
