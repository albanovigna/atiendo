import { DomainError } from '../shared/domain-error.js';

export type OrderStatus = 'pending' | 'confirmed' | 'cancelled';

export type OrderLineProps = {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPriceAmount: number;
};

export type OrderProps = {
  id: string;
  businessId: string;
  customerId: string;
  conversationId: string | null;
  sourceMessageId: string | null;
  status: OrderStatus;
  currency: string;
  notes: string | null;
  items: OrderLineProps[];
  createdAt: Date;
};

export class Order {
  private constructor(private props: OrderProps) {}

  static create(props: OrderProps): Order {
    if (props.items.length === 0) {
      throw new DomainError('empty_order', 'El pedido no tiene productos.');
    }
    for (const item of props.items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 99) {
        throw new DomainError('invalid_quantity', 'La cantidad tiene que ser un entero entre 1 y 99.');
      }
      if (!Number.isInteger(item.unitPriceAmount) || item.unitPriceAmount < 0) {
        throw new DomainError('invalid_price', 'El precio del ítem no es válido.');
      }
    }
    return new Order({
      ...props,
      notes: props.notes?.trim() || null,
      items: props.items.map((item) => ({ ...item })),
    });
  }

  static rehydrate(props: OrderProps): Order {
    return new Order(props);
  }

  get id(): string {
    return this.props.id;
  }

  get businessId(): string {
    return this.props.businessId;
  }

  get status(): OrderStatus {
    return this.props.status;
  }

  get totalAmount(): number {
    return this.props.items.reduce((sum, item) => sum + item.quantity * item.unitPriceAmount, 0);
  }

  get items(): OrderLineProps[] {
    return this.props.items.map((item) => ({ ...item }));
  }

  get sourceMessageId(): string | null {
    return this.props.sourceMessageId;
  }

  get conversationId(): string | null {
    return this.props.conversationId;
  }

  get customerId(): string {
    return this.props.customerId;
  }

  get currency(): string {
    return this.props.currency;
  }

  get notes(): string | null {
    return this.props.notes;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  transitionTo(next: OrderStatus): void {
    if (this.props.status === next) return;
    const allowed: Record<OrderStatus, OrderStatus[]> = {
      pending: ['confirmed', 'cancelled'],
      confirmed: ['cancelled'],
      cancelled: [],
    };
    if (!allowed[this.props.status].includes(next)) {
      throw new DomainError(
        'invalid_order_transition',
        `No se puede pasar el pedido de ${this.props.status} a ${next}.`,
      );
    }
    this.props.status = next;
  }

  toProps(): OrderProps {
    return { ...this.props, items: this.items };
  }
}
