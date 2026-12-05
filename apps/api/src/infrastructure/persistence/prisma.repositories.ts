import { Injectable } from '@nestjs/common';
import { Order } from '../../domain/sales/order.js';
import { Appointment } from '../../domain/scheduling/appointment.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  AppointmentRepository,
  BusinessRepository,
  ConversationRepository,
  CustomerRepository,
  OrderRepository,
  ProductRepository,
  type BookSlotResult,
  type ConversationSummary,
  type PlaceOrderFailure,
  type PlaceOrderInput,
} from '../../application/ports/repositories.js';
import {
  toAppointmentView,
  toBusiness,
  toConversation,
  toCustomer,
  toMessage,
  toOrderView,
  toProduct,
  toSlot,
} from './mappers.js';
import { PrismaService } from './prisma.service.js';

const orderInclude = { items: true, customer: true } as const;
const appointmentInclude = { customer: true } as const;

class StockConflict extends Error {
  constructor(
    readonly productId: string,
    readonly productName: string,
    readonly available: number,
  ) {
    super('insufficient_stock');
  }
}

@Injectable()
export class PrismaBusinessRepository extends BusinessRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findById(id: string) {
    const row = await this.prisma.business.findUnique({ where: { id } });
    return row ? toBusiness(row) : null;
  }

  async findBySlug(slug: string) {
    const row = await this.prisma.business.findUnique({ where: { slug } });
    return row ? toBusiness(row) : null;
  }
}

@Injectable()
export class PrismaCustomerRepository extends CustomerRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findById(id: string) {
    const row = await this.prisma.customer.findUnique({ where: { id } });
    return row ? toCustomer(row) : null;
  }

  async create(customer: import('../../domain/identity/customer.js').Customer) {
    const props = customer.toProps();
    await this.prisma.customer.create({ data: props });
  }

  async findByExternal(businessId: string, channel: string, externalId: string) {
    const row = await this.prisma.customer.findFirst({
      where: { businessId, channel: channel as 'web' | 'whatsapp', externalId },
    });
    return row ? toCustomer(row) : null;
  }
}

@Injectable()
export class PrismaProductRepository extends ProductRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async list(businessId: string) {
    const rows = await this.prisma.product.findMany({ where: { businessId }, orderBy: { name: 'asc' } });
    return rows.map(toProduct);
  }

  async findById(id: string) {
    const row = await this.prisma.product.findUnique({ where: { id } });
    return row ? toProduct(row) : null;
  }

  async findBySku(businessId: string, sku: string) {
    const row = await this.prisma.product.findUnique({ where: { businessId_sku: { businessId, sku } } });
    return row ? toProduct(row) : null;
  }

  async create(product: import('../../domain/catalog/product.js').Product) {
    await this.prisma.product.create({ data: product.toProps() });
  }

  async update(product: import('../../domain/catalog/product.js').Product) {
    const props = product.toProps();
    await this.prisma.product.update({ where: { id: props.id }, data: props });
  }
}

@Injectable()
export class PrismaConversationRepository extends ConversationRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(conversation: import('../../domain/conversation/conversation.js').Conversation) {
    await this.prisma.conversation.create({ data: conversation.toProps() });
  }

  async findById(id: string) {
    const row = await this.prisma.conversation.findUnique({ where: { id } });
    return row ? toConversation(row) : null;
  }

  async save(conversation: import('../../domain/conversation/conversation.js').Conversation) {
    const props = conversation.toProps();
    await this.prisma.conversation.update({
      where: { id: props.id },
      data: { status: props.status, updatedAt: props.updatedAt },
    });
  }

  async nextPosition(conversationId: string) {
    const last = await this.prisma.message.findFirst({
      where: { conversationId },
      orderBy: { position: 'desc' },
    });
    return (last?.position ?? 0) + 1;
  }

  async appendMessage(message: import('../../domain/conversation/conversation.js').Message) {
    const props = message.toProps();
    await this.prisma.message.create({
      data: {
        id: props.id,
        conversationId: props.conversationId,
        role: props.role,
        content: props.content,
        internal: props.internal,
        toolName: props.toolName,
        toolCallId: props.toolCallId,
        toolCalls: props.toolCalls ? (props.toolCalls as Prisma.InputJsonValue) : undefined,
        position: props.position,
        createdAt: props.createdAt,
      },
    });
  }

  async deleteMessage(id: string) {
    await this.prisma.message.delete({ where: { id } }).catch(() => undefined);
  }

  async listMessages(conversationId: string) {
    const rows = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { position: 'asc' },
    });
    return rows.map(toMessage);
  }

  async listForBusiness(businessId: string): Promise<ConversationSummary[]> {
    const rows = await this.prisma.conversation.findMany({
      where: { businessId },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: {
        customer: true,
        messages: { where: { internal: false }, orderBy: { position: 'desc' }, take: 1 },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      customerId: row.customerId,
      customerName: row.customer.name,
      channel: row.channel,
      status: row.status,
      updatedAt: row.updatedAt,
      lastMessage: row.messages[0]?.content ?? null,
    }));
  }
}

@Injectable()
export class PrismaOrderRepository extends OrderRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  /**
   * Stock is decremented in the same transaction as the insert.
   * The conditional update is the concurrency boundary; pricing and totals stay in the domain.
   */
  async place(input: PlaceOrderInput) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (input.order.sourceMessageId) {
          const existing = await tx.order.findUnique({
            where: { sourceMessageId: input.order.sourceMessageId },
            include: orderInclude,
          });
          if (existing) return { ok: false as const, code: 'duplicate' as const, existing: toOrderView(existing) };
        }

        for (const line of input.order.items) {
          const updated = await tx.product.updateMany({
            where: { id: line.productId, active: true, stock: { gte: line.quantity } },
            data: { stock: { decrement: line.quantity } },
          });
          if (updated.count !== 1) {
            const current = await tx.product.findUnique({ where: { id: line.productId } });
            throw new StockConflict(line.productId, current?.name ?? 'producto', current?.stock ?? 0);
          }
        }

        const created = await tx.order.create({
          data: {
            id: input.order.id,
            businessId: input.order.businessId,
            customerId: input.order.customerId,
            conversationId: input.order.conversationId,
            sourceMessageId: input.order.sourceMessageId,
            status: input.order.status,
            currency: input.order.currency,
            notes: input.order.notes,
            createdAt: input.order.createdAt,
            items: {
              create: input.order.items.map((item) => ({
                id: item.id,
                productId: item.productId,
                productName: item.productName,
                sku: item.sku,
                quantity: item.quantity,
                unitPriceAmount: item.unitPriceAmount,
              })),
            },
          },
          include: orderInclude,
        });
        return { ok: true as const, order: toOrderView(created) };
      });
    } catch (error) {
      if (error instanceof StockConflict) {
        const failure: PlaceOrderFailure = {
          ok: false,
          code: 'insufficient_stock',
          productId: error.productId,
          productName: error.productName,
          available: error.available,
        };
        return failure;
      }
      if (isUniqueViolation(error) && input.order.sourceMessageId) {
        const existing = await this.findBySourceMessage(input.order.sourceMessageId);
        if (existing) return { ok: false as const, code: 'duplicate' as const, existing };
      }
      throw error;
    }
  }

  async findBySourceMessage(sourceMessageId: string) {
    const row = await this.prisma.order.findUnique({ where: { sourceMessageId }, include: orderInclude });
    return row ? toOrderView(row) : null;
  }

  async listForBusiness(businessId: string) {
    const rows = await this.prisma.order.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
      include: orderInclude,
      take: 100,
    });
    return rows.map(toOrderView);
  }

  async findById(id: string) {
    const row = await this.prisma.order.findUnique({ where: { id }, include: orderInclude });
    return row ? toOrderView(row) : null;
  }

  async saveStatus(order: Order, options: { restoreStock: boolean }) {
    await this.prisma.$transaction(async (tx) => {
      if (options.restoreStock) {
        for (const item of order.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }
      await tx.order.update({ where: { id: order.id }, data: { status: order.status } });
    });
  }
}

@Injectable()
export class PrismaAppointmentRepository extends AppointmentRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listSlots(businessId: string) {
    const rows = await this.prisma.appointmentSlot.findMany({
      where: { businessId },
      orderBy: { startsAt: 'asc' },
    });
    return rows.map(toSlot);
  }

  async book(input: { appointment: Appointment }): Promise<BookSlotResult> {
    const appointment = input.appointment;
    try {
      const view = await this.prisma.$transaction(async (tx) => {
        if (appointment.sourceMessageId) {
          const existing = await tx.appointment.findUnique({
            where: { sourceMessageId: appointment.sourceMessageId },
            include: appointmentInclude,
          });
          if (existing) return { duplicate: toAppointmentView(existing) };
        }
        const slot = await tx.appointmentSlot.findUnique({ where: { id: appointment.slotId } });
        if (!slot || slot.bookedCount >= slot.capacity || slot.startsAt.getTime() <= Date.now()) {
          return { unavailable: true as const };
        }
        const reserved = await tx.appointmentSlot.updateMany({
          where: { id: slot.id, bookedCount: slot.bookedCount },
          data: { bookedCount: { increment: 1 } },
        });
        if (reserved.count !== 1) return { unavailable: true as const };
        const created = await tx.appointment.create({
          data: {
            id: appointment.id,
            businessId: appointment.businessId,
            customerId: appointment.customerId,
            conversationId: appointment.conversationId,
            sourceMessageId: appointment.sourceMessageId,
            slotId: appointment.slotId,
            serviceName: appointment.serviceName,
            startsAt: appointment.startsAt,
            endsAt: appointment.endsAt,
            status: appointment.status,
            notes: appointment.notes,
            createdAt: appointment.createdAt,
          },
          include: appointmentInclude,
        });
        return { created: toAppointmentView(created) };
      });

      if ('duplicate' in view && view.duplicate) {
        return { ok: false, code: 'duplicate', message: 'Ese mensaje ya reservó un turno.', existing: view.duplicate };
      }
      if ('unavailable' in view) {
        return { ok: false, code: 'slot_unavailable', message: 'Ese turno ya no está libre.' };
      }
      return { ok: true, appointment: view.created };
    } catch (error) {
      if (isUniqueViolation(error) && appointment.sourceMessageId) {
        const existing = await this.findBySourceMessage(appointment.sourceMessageId);
        if (existing) return { ok: false, code: 'duplicate', message: 'Ese mensaje ya reservó un turno.', existing };
      }
      throw error;
    }
  }

  async findBySourceMessage(sourceMessageId: string) {
    const row = await this.prisma.appointment.findUnique({
      where: { sourceMessageId },
      include: appointmentInclude,
    });
    return row ? toAppointmentView(row) : null;
  }

  async listForBusiness(businessId: string) {
    const rows = await this.prisma.appointment.findMany({
      where: { businessId },
      orderBy: { startsAt: 'asc' },
      include: appointmentInclude,
      take: 100,
    });
    return rows.map(toAppointmentView);
  }

  async findById(id: string) {
    const row = await this.prisma.appointment.findUnique({ where: { id }, include: appointmentInclude });
    return row ? toAppointmentView(row) : null;
  }

  async cancel(appointment: Appointment) {
    await this.prisma.$transaction(async (tx) => {
      await tx.appointment.update({ where: { id: appointment.id }, data: { status: 'cancelled' } });
      await tx.appointmentSlot.updateMany({
        where: { id: appointment.slotId, bookedCount: { gt: 0 } },
        data: { bookedCount: { decrement: 1 } },
      });
    });
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
