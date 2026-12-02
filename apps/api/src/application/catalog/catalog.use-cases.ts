import { Injectable } from '@nestjs/common';
import { Product } from '../../domain/catalog/product.js';
import { searchCatalog } from '../../domain/catalog/search-catalog.js';
import { formatArs } from '../../domain/shared/money.js';
import { IdGenerator } from '../ports/id-generator.js';
import { ProductRepository } from '../ports/repositories.js';

export type ProductView = {
  id: string;
  name: string;
  description: string;
  sku: string;
  priceAmount: number;
  priceLabel: string;
  currency: string;
  stock: number;
  active: boolean;
};

export function toProductView(product: Product): ProductView {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    sku: product.sku,
    priceAmount: product.priceAmount,
    priceLabel: formatArs(product.priceAmount),
    currency: product.currency,
    stock: product.stock,
    active: product.active,
  };
}

@Injectable()
export class SearchProductsUseCase {
  constructor(private readonly products: ProductRepository) {}

  async execute(businessId: string, query: string): Promise<ProductView[]> {
    const catalog = await this.products.list(businessId);
    return searchCatalog(catalog, query).map(toProductView);
  }
}

@Injectable()
export class ListProductsUseCase {
  constructor(private readonly products: ProductRepository) {}

  async execute(businessId: string): Promise<ProductView[]> {
    const catalog = await this.products.list(businessId);
    return catalog
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      .map(toProductView);
  }
}

export type UpsertProductInput = {
  businessId: string;
  id?: string;
  name: string;
  description: string;
  sku: string;
  priceAmount: number;
  stock: number;
  active: boolean;
};

@Injectable()
export class UpsertProductUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly ids: IdGenerator,
  ) {}

  async execute(input: UpsertProductInput): Promise<ProductView> {
    if (input.id) {
      const current = await this.products.findById(input.id);
      if (!current || current.businessId !== input.businessId) {
        throw new Error('product_not_found');
      }
      const next = Product.create({
        ...current.toProps(),
        name: input.name,
        description: input.description,
        sku: input.sku,
        priceAmount: input.priceAmount,
        stock: input.stock,
        active: input.active,
      });
      const skuOwner = await this.products.findBySku(input.businessId, next.sku);
      if (skuOwner && skuOwner.id !== next.id) {
        throw new Error('sku_taken');
      }
      await this.products.update(next);
      return toProductView(next);
    }

    const product = Product.create({
      id: this.ids.next(),
      businessId: input.businessId,
      name: input.name,
      description: input.description,
      sku: input.sku,
      priceAmount: input.priceAmount,
      currency: 'ARS',
      stock: input.stock,
      active: input.active,
    });
    const skuOwner = await this.products.findBySku(input.businessId, product.sku);
    if (skuOwner) throw new Error('sku_taken');
    await this.products.create(product);
    return toProductView(product);
  }
}
