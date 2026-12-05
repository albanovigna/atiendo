import { Appointment, AppointmentSlot } from '../../src/domain/scheduling/appointment.js';
import { Business } from '../../src/domain/identity/business.js';
import { Conversation, Message } from '../../src/domain/conversation/conversation.js';
import { Customer } from '../../src/domain/identity/customer.js';
import { Product } from '../../src/domain/catalog/product.js';
import { Order } from '../../src/domain/sales/order.js';
import type { DomainEvent } from '../../src/application/ports/event-bus.js';
import { EventBus } from '../../src/application/ports/event-bus.js';
import type { InboundMessageJob } from '../../src/application/ports/inbound-queue.js';
import { InboundQueue } from '../../src/application/ports/inbound-queue.js';
import {
  AppointmentRepository,
  BusinessRepository,
  ConversationRepository,
  CustomerRepository,
  OrderRepository,
  ProductRepository,
  type AppointmentView,
  type BookSlotResult,
  type ConversationSummary,
  type OrderView,
  type PlaceOrderInput,
} from '../../src/application/ports/repositories.js';

export class Memory {
  businesses: Business[] = [];
  customers: Customer[] = [];
  products: Product[] = [];
  conversations: Conversation[] = [];
  messages: Message[] = [];
  orders: OrderView[] = [];
  slots: AppointmentSlot[] = [];
  appointments: AppointmentView[] = [];
  events: DomainEvent[] = [];
  jobs: InboundMessageJob[] = [];
}

export class MemoryBusinesses extends BusinessRepository {
  constructor(private readonly memory: Memory) {
    super();
  }
  findById(id: string) {
    return Promise.resolve(this.memory.businesses.find((item) => item.id === id) ?? null);
  }
  findBySlug(slug: string) {
    return Promise.resolve(this.memory.businesses.find((item) => item.slug === slug) ?? null);
  }
}

export class MemoryCustomers extends CustomerRepository {
  constructor(private readonly memory: Memory) {
    super();
  }
  findById(id: string) {
    return Promise.resolve(this.memory.customers.find((item) => item.id === id) ?? null);
  }
  create(customer: Customer) {
    this.memory.customers.push(customer);
    return Promise.resolve();
  }
  findByExternal(businessId: string, channel: string, externalId: string) {
    return Promise.resolve(
      this.memory.customers.find(
        (item) => item.businessId === businessId && item.channel === channel && item.toProps().externalId === externalId,
      ) ?? null,
    );
  }
}

export class MemoryProducts extends ProductRepository {
  constructor(private readonly memory: Memory) {
    super();
  }
  list(businessId: string) {
    return Promise.resolve(this.memory.products.filter((item) => item.businessId === businessId));
  }
  findById(id: string) {
    return Promise.resolve(this.memory.products.find((item) => item.id === id) ?? null);
  }
  findBySku(businessId: string, sku: string) {
    return Promise.resolve(this.memory.products.find((item) => item.businessId === businessId && item.sku === sku) ?? null);
  }
  create(product: Product) {
    this.memory.products.push(product);
    return Promise.resolve();
  }
  update(product: Product) {
    this.memory.products = this.memory.products.map((item) => (item.id === product.id ? product : item));
    return Promise.resolve();
  }
}

export class MemoryConversations extends ConversationRepository {
  constructor(private readonly memory: Memory) {
    super();
  }
  create(conversation: Conversation) {
    this.memory.conversations.push(conversation);
    return Promise.resolve();
  }
  findById(id: string) {
    return Promise.resolve(this.memory.conversations.find((item) => item.id === id) ?? null);
  }
  save(conversation: Conversation) {
    this.memory.conversations = this.memory.conversations.map((item) => (item.id === conversation.id ? conversation : item));
    return Promise.resolve();
  }
  nextPosition(conversationId: string) {
    const positions = this.memory.messages.filter((item) => item.conversationId === conversationId).map((item) => item.position);
    return Promise.resolve((positions.sort((a, b) => b - a)[0] ?? 0) + 1);
  }
  appendMessage(message: Message) {
    this.memory.messages.push(message);
    return Promise.resolve();
  }
  deleteMessage(id: string) {
    this.memory.messages = this.memory.messages.filter((item) => item.id !== id);
    return Promise.resolve();
  }
  listMessages(conversationId: string) {
    return Promise.resolve(
      this.memory.messages
        .filter((item) => item.conversationId === conversationId)
        .slice()
        .sort((a, b) => a.position - b.position),
    );
  }
  listForBusiness(businessId: string): Promise<ConversationSummary[]> {
    const rows = this.memory.conversations
      .filter((item) => item.businessId === businessId)
      .map((conversation) => {
        const customer = this.memory.customers.find((item) => item.id === conversation.customerId);
        const last = this.memory.messages
          .filter((item) => item.conversationId === conversation.id && !item.internal)
          .sort((a, b) => b.position - a.position)[0];
        return {
          id: conversation.id,
          customerId: conversation.customerId,
          customerName: customer?.name ?? '',
          channel: conversation.channel,
          status: conversation.status,
          updatedAt: conversation.updatedAt,
          lastMessage: last?.content ?? null,
        };
      });
    return Promise.resolve(rows);
  }
}

export class MemoryOrders extends OrderRepository {
  constructor(private readonly memory: Memory) {
    super();
  }

  place(input: PlaceOrderInput) {
    if (input.order.sourceMessageId) {
      const existing = this.memory.orders.find((item) => item.id && input.order.sourceMessageId && item.conversationId === input.order.conversationId && item.items.length > 0 && this.sameSource(item, input.order.sourceMessageId));
      if (existing) return Promise.resolve({ ok: false as const, code: 'duplicate' as const, existing });
    }
    for (const line of input.order.items) {
      const product = this.memory.products.find((item) => item.id === line.productId);
      if (!product || !product.active || product.stock < line.quantity) {
        return Promise.resolve({
          ok: false as const,
          code: 'insufficient_stock' as const,
          productId: line.productId,
          productName: product?.name,
          available: product?.stock ?? 0,
        });
      }
    }
    for (const line of input.order.items) {
      const product = this.memory.products.find((item) => item.id === line.productId);
      if (!product) continue;
      const next = Product.rehydrate({ ...product.toProps(), stock: product.stock - line.quantity });
      this.memory.products = this.memory.products.map((item) => (item.id === next.id ? next : item));
    }
    const customer = this.memory.customers.find((item) => item.id === input.order.customerId);
    const view = this.toView(input.order, customer?.name ?? '');
    this.memory.orders.push(view);
    this.sources.set(view.id, input.order.sourceMessageId);
    return Promise.resolve({ ok: true as const, order: view });
  }

  private readonly sources = new Map<string, string | null>();

  private sameSource(order: OrderView, sourceMessageId: string) {
    return this.sources.get(order.id) === sourceMessageId;
  }

  findBySourceMessage(sourceMessageId: string) {
    const id = [...this.sources.entries()].find(([, source]) => source === sourceMessageId)?.[0];
    return Promise.resolve(this.memory.orders.find((item) => item.id === id) ?? null);
  }

  listForBusiness(businessId: string) {
    return Promise.resolve(this.memory.orders.filter((item) => item.businessId === businessId));
  }

  findById(id: string) {
    return Promise.resolve(this.memory.orders.find((item) => item.id === id) ?? null);
  }

  saveStatus(order: Order, options: { restoreStock: boolean }) {
    if (options.restoreStock) {
      for (const item of order.items) {
        const product = this.memory.products.find((entry) => entry.id === item.productId);
        if (!product) continue;
        const next = Product.rehydrate({ ...product.toProps(), stock: product.stock + item.quantity });
        this.memory.products = this.memory.products.map((entry) => (entry.id === next.id ? next : entry));
      }
    }
    this.memory.orders = this.memory.orders.map((item) => (item.id === order.id ? { ...item, status: order.status } : item));
    return Promise.resolve();
  }

  private toView(order: Order, customerName: string): OrderView {
    return {
      id: order.id,
      businessId: order.businessId,
      customerId: order.customerId,
      customerName,
      conversationId: order.conversationId,
      status: order.status,
      totalAmount: order.totalAmount,
      currency: order.currency,
      notes: order.notes,
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity,
        unitPriceAmount: item.unitPriceAmount,
      })),
    };
  }
}

export class MemoryAppointments extends AppointmentRepository {
  constructor(private readonly memory: Memory) {
    super();
  }
  private readonly sources = new Map<string, string | null>();

  listSlots(businessId: string) {
    return Promise.resolve(this.memory.slots.filter((item) => item.businessId === businessId));
  }

  book(input: { appointment: Appointment }): Promise<BookSlotResult> {
    const appointment = input.appointment;
    if (appointment.sourceMessageId) {
      const existingId = [...this.sources.entries()].find(([, source]) => source === appointment.sourceMessageId)?.[0];
      const existing = this.memory.appointments.find((item) => item.id === existingId);
      if (existing) return Promise.resolve({ ok: false, code: 'duplicate', message: 'duplicado', existing });
    }
    const slot = this.memory.slots.find((item) => item.id === appointment.slotId);
    if (!slot || !slot.hasCapacity()) {
      return Promise.resolve({ ok: false, code: 'slot_unavailable', message: 'Ese turno ya no está libre.' });
    }
    const next = AppointmentSlot.rehydrate({ ...slot.toProps(), bookedCount: slot.bookedCount + 1 });
    this.memory.slots = this.memory.slots.map((item) => (item.id === next.id ? next : item));
    const customer = this.memory.customers.find((item) => item.id === appointment.customerId);
    const view: AppointmentView = {
      id: appointment.id,
      businessId: appointment.businessId,
      customerId: appointment.customerId,
      customerName: customer?.name ?? '',
      conversationId: appointment.conversationId,
      slotId: appointment.slotId,
      serviceName: appointment.serviceName,
      startsAt: appointment.startsAt,
      endsAt: appointment.endsAt,
      status: appointment.status,
      notes: appointment.notes,
      createdAt: appointment.createdAt,
    };
    this.memory.appointments.push(view);
    this.sources.set(view.id, appointment.sourceMessageId);
    return Promise.resolve({ ok: true, appointment: view });
  }

  findBySourceMessage(sourceMessageId: string) {
    const id = [...this.sources.entries()].find(([, source]) => source === sourceMessageId)?.[0];
    return Promise.resolve(this.memory.appointments.find((item) => item.id === id) ?? null);
  }

  listForBusiness(businessId: string) {
    return Promise.resolve(this.memory.appointments.filter((item) => item.businessId === businessId));
  }

  findById(id: string) {
    return Promise.resolve(this.memory.appointments.find((item) => item.id === id) ?? null);
  }

  cancel(appointment: Appointment) {
    this.memory.appointments = this.memory.appointments.map((item) =>
      item.id === appointment.id ? { ...item, status: 'cancelled' as const } : item,
    );
    const slot = this.memory.slots.find((item) => item.id === appointment.slotId);
    if (slot && slot.bookedCount > 0) {
      const next = AppointmentSlot.rehydrate({ ...slot.toProps(), bookedCount: slot.bookedCount - 1 });
      this.memory.slots = this.memory.slots.map((item) => (item.id === next.id ? next : item));
    }
    return Promise.resolve();
  }
}

export class MemoryEvents extends EventBus {
  constructor(private readonly memory: Memory) {
    super();
  }
  publish(event: DomainEvent) {
    this.memory.events.push(event);
    return Promise.resolve();
  }
}

export class MemoryQueue extends InboundQueue {
  constructor(private readonly memory: Memory) {
    super();
  }
  enqueue(job: InboundMessageJob) {
    this.memory.jobs.push(job);
    return Promise.resolve();
  }
}
