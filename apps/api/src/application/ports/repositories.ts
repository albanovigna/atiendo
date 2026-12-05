import type { Product } from '../../domain/catalog/product.js';
import type { Conversation, Message } from '../../domain/conversation/conversation.js';
import type { Business } from '../../domain/identity/business.js';
import type { Customer } from '../../domain/identity/customer.js';
import type { Order, OrderStatus } from '../../domain/sales/order.js';
import type { Appointment, AppointmentSlot, AppointmentStatus } from '../../domain/scheduling/appointment.js';

export type ConversationSummary = {
  id: string;
  customerId: string;
  customerName: string;
  channel: string;
  status: string;
  updatedAt: Date;
  lastMessage: string | null;
};

export type OrderView = {
  id: string;
  businessId: string;
  customerId: string;
  customerName: string;
  conversationId: string | null;
  status: OrderStatus;
  totalAmount: number;
  currency: string;
  notes: string | null;
  createdAt: Date;
  items: {
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    unitPriceAmount: number;
  }[];
};

export type AppointmentView = {
  id: string;
  businessId: string;
  customerId: string;
  customerName: string;
  conversationId: string | null;
  slotId: string;
  serviceName: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  notes: string | null;
  createdAt: Date;
};

export type PlaceOrderInput = {
  order: Order;
  lines: { productId: string; quantity: number }[];
};

export type PlaceOrderFailure = {
  ok: false;
  code: 'insufficient_stock' | 'duplicate';
  productId?: string;
  productName?: string;
  available?: number;
  existing?: OrderView;
};

export abstract class BusinessRepository {
  abstract findById(id: string): Promise<Business | null>;
  abstract findBySlug(slug: string): Promise<Business | null>;
}

export abstract class CustomerRepository {
  abstract findById(id: string): Promise<Customer | null>;
  abstract create(customer: Customer): Promise<void>;
  abstract findByExternal(businessId: string, channel: string, externalId: string): Promise<Customer | null>;
}

export abstract class ProductRepository {
  abstract list(businessId: string): Promise<Product[]>;
  abstract findById(id: string): Promise<Product | null>;
  abstract findBySku(businessId: string, sku: string): Promise<Product | null>;
  abstract create(product: Product): Promise<void>;
  abstract update(product: Product): Promise<void>;
}

export abstract class ConversationRepository {
  abstract create(conversation: Conversation): Promise<void>;
  abstract findById(id: string): Promise<Conversation | null>;
  abstract save(conversation: Conversation): Promise<void>;
  abstract nextPosition(conversationId: string): Promise<number>;
  abstract appendMessage(message: Message): Promise<void>;
  abstract deleteMessage(id: string): Promise<void>;
  abstract listMessages(conversationId: string): Promise<Message[]>;
  abstract listForBusiness(businessId: string): Promise<ConversationSummary[]>;
}

export abstract class OrderRepository {
  abstract place(input: PlaceOrderInput): Promise<{ ok: true; order: OrderView } | PlaceOrderFailure>;
  abstract findBySourceMessage(sourceMessageId: string): Promise<OrderView | null>;
  abstract listForBusiness(businessId: string): Promise<OrderView[]>;
  abstract findById(id: string): Promise<OrderView | null>;
  abstract saveStatus(order: Order, options: { restoreStock: boolean }): Promise<void>;
}

export type BookSlotInput = {
  appointment: Appointment;
};

export type BookSlotResult =
  | { ok: true; appointment: AppointmentView }
  | { ok: false; code: 'slot_unavailable' | 'duplicate'; message: string; existing?: AppointmentView };

export abstract class AppointmentRepository {
  abstract listSlots(businessId: string): Promise<AppointmentSlot[]>;
  abstract book(input: BookSlotInput): Promise<BookSlotResult>;
  abstract findBySourceMessage(sourceMessageId: string): Promise<AppointmentView | null>;
  abstract listForBusiness(businessId: string): Promise<AppointmentView[]>;
  abstract findById(id: string): Promise<AppointmentView | null>;
  abstract cancel(appointment: Appointment): Promise<void>;
}
