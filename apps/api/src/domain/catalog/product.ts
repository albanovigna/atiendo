import { DomainError } from '../shared/domain-error.js';

export type ProductProps = {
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

export class Product {
  private constructor(private readonly props: ProductProps) {}

  static create(props: ProductProps): Product {
    const name = props.name.trim();
    const sku = props.sku.trim().toUpperCase();
    if (name.length < 2) {
      throw new DomainError('invalid_name', 'El nombre del producto es obligatorio.');
    }
    if (!/^[A-Z0-9-]{2,32}$/.test(sku)) {
      throw new DomainError('invalid_sku', 'El SKU usa letras, números y guiones (2 a 32).');
    }
    if (!Number.isInteger(props.priceAmount) || props.priceAmount < 0) {
      throw new DomainError('invalid_price', 'El precio tiene que ser un entero en pesos, cero o más.');
    }
    if (!Number.isInteger(props.stock) || props.stock < 0) {
      throw new DomainError('invalid_stock', 'El stock tiene que ser un entero, cero o más.');
    }
    return new Product({
      ...props,
      name,
      sku,
      description: props.description.trim(),
      currency: props.currency || 'ARS',
    });
  }

  static rehydrate(props: ProductProps): Product {
    return new Product(props);
  }

  get id(): string {
    return this.props.id;
  }

  get businessId(): string {
    return this.props.businessId;
  }

  get name(): string {
    return this.props.name;
  }

  get description(): string {
    return this.props.description;
  }

  get sku(): string {
    return this.props.sku;
  }

  get priceAmount(): number {
    return this.props.priceAmount;
  }

  get currency(): string {
    return this.props.currency;
  }

  get stock(): number {
    return this.props.stock;
  }

  get active(): boolean {
    return this.props.active;
  }

  toProps(): ProductProps {
    return { ...this.props };
  }
}
