import { Injectable } from '@nestjs/common';
import { resolveProduct } from '../../domain/catalog/search-catalog.js';
import { DomainError } from '../../domain/shared/domain-error.js';
import { formatArs } from '../../domain/shared/money.js';
import { Order } from '../../domain/sales/order.js';
import type { OrderStatus } from '../../domain/sales/order.js';
import { Clock } from '../ports/clock.js';
import { EventBus } from '../ports/event-bus.js';
import { IdGenerator } from '../ports/id-generator.js';
import { OrderRepository, ProductRepository, type OrderView } from '../ports/repositories.js';

export type CreateOrderItemInput = {
  productQuery: string;
  quantity: number;
};

export type CreateOrderInput = {
  businessId: string;
  customerId: string;
  customerName: string;
  conversationId: string | null;
  sourceMessageId: string | null;
  items: CreateOrderItemInput[];
  notes?: string | null;
};

export type CreateOrderResult =
  | {
      ok: true;
      order: OrderView & { totalLabel: string; customerName: string };
    }
  | {
      ok: false;
      code: string;
      message: string;
      candidates?: { name: string; sku: string; priceLabel: string; stock: number }[];
      available?: number;
      productName?: string;
    };

@Injectable()
export class CreateOrderUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly orders: OrderRepository,
    private readonly events: EventBus,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: CreateOrderInput): Promise<CreateOrderResult> {
    if (input.sourceMessageId) {
      const existing = await this.orders.findBySourceMessage(input.sourceMessageId);
      if (existing) {
        return { ok: true, order: decorate(existing, input.customerName) };
      }
    }

    const catalog = await this.products.list(input.businessId);
    const resolved: { productId: string; productName: string; sku: string; quantity: number; unitPriceAmount: number }[] = [];

    for (const item of input.items) {
      const match = resolveProduct(catalog, item.productQuery);
      if (match.kind === 'none') {
        return {
          ok: false,
          code: 'not_found',
          message: `No encontré un producto para "${item.productQuery}".`,
        };
      }
      if (match.kind === 'many') {
        return {
          ok: false,
          code: 'ambiguous',
          message: `Hay más de un producto para "${item.productQuery}". Hay que elegir uno.`,
          candidates: match.products.map((product) => ({
            name: product.name,
            sku: product.sku,
            priceLabel: formatArs(product.priceAmount),
            stock: product.stock,
          })),
        };
      }
      resolved.push({
        productId: match.product.id,
        productName: match.product.name,
        sku: match.product.sku,
        quantity: item.quantity,
        unitPriceAmount: match.product.priceAmount,
      });
    }

    let order: Order;
    try {
      order = Order.create({
        id: this.ids.next(),
        businessId: input.businessId,
        customerId: input.customerId,
        conversationId: input.conversationId,
        sourceMessageId: input.sourceMessageId,
        status: 'pending',
        currency: 'ARS',
        notes: input.notes ?? null,
        createdAt: this.clock.now(),
        items: resolved.map((line) => ({
          id: this.ids.next(),
          productId: line.productId,
          productName: line.productName,
          sku: line.sku,
          quantity: line.quantity,
          unitPriceAmount: line.unitPriceAmount,
        })),
      });
    } catch (error) {
      if (error instanceof DomainError) {
        return { ok: false, code: error.code, message: error.message };
      }
      throw error;
    }

    const placed = await this.orders.place({
      order,
      lines: order.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    });

    if (!placed.ok) {
      if (placed.code === 'duplicate' && placed.existing) {
        return { ok: true, order: decorate(placed.existing, input.customerName) };
      }
      return {
        ok: false,
        code: 'insufficient_stock',
        message: `No alcanza el stock de ${placed.productName ?? 'ese producto'}.`,
        available: placed.available,
        productName: placed.productName,
      };
    }

    await this.events.publish({
      type: 'order.created',
      occurredAt: this.clock.now().toISOString(),
      payload: {
        orderId: placed.order.id,
        businessId: input.businessId,
        conversationId: input.conversationId,
        totalAmount: placed.order.totalAmount,
      },
    });

    return { ok: true, order: decorate(placed.order, input.customerName) };
  }
}

function decorate(order: OrderView, customerName: string): OrderView & { totalLabel: string; customerName: string } {
  return {
    ...order,
    customerName: order.customerName || customerName,
    totalLabel: formatArs(order.totalAmount),
  };
}

@Injectable()
export class ListOrdersUseCase {
  constructor(private readonly orders: OrderRepository) {}

  execute(businessId: string): Promise<OrderView[]> {
    return this.orders.listForBusiness(businessId);
  }
}

@Injectable()
export class UpdateOrderStatusUseCase {
  constructor(
    private readonly orders: OrderRepository,
    private readonly events: EventBus,
    private readonly clock: Clock,
  ) {}

  async execute(businessId: string, orderId: string, status: OrderStatus): Promise<OrderView> {
    const current = await this.orders.findById(orderId);
    if (!current || current.businessId !== businessId) {
      throw new Error('order_not_found');
    }
    const order = Order.rehydrate({
      id: current.id,
      businessId: current.businessId,
      customerId: current.customerId,
      conversationId: current.conversationId,
      sourceMessageId: null,
      status: current.status,
      currency: current.currency,
      notes: current.notes,
      createdAt: current.createdAt,
      items: current.items.map((item) => ({
        id: item.productId,
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity,
        unitPriceAmount: item.unitPriceAmount,
      })),
    });
    const previous = order.status;
    order.transitionTo(status);
    const restoreStock = previous !== 'cancelled' && order.status === 'cancelled';
    await this.orders.saveStatus(order, { restoreStock });
    if (restoreStock) {
      await this.events.publish({
        type: 'order.cancelled',
        occurredAt: this.clock.now().toISOString(),
        payload: { orderId: order.id, businessId },
      });
    }
    const updated = await this.orders.findById(order.id);
    if (!updated) throw new Error('order_not_found');
    return updated;
  }
}
