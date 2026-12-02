import { describe, expect, it } from 'vitest';
import { Product } from './catalog/product.js';
import { resolveProduct, searchCatalog } from './catalog/search-catalog.js';
import { DomainError } from './shared/domain-error.js';
import { formatArs } from './shared/money.js';
import { zonedTimeToUtc } from './shared/time.js';
import { Order } from './sales/order.js';
import { AppointmentSlot } from './scheduling/appointment.js';

const product = (overrides: Partial<Parameters<typeof Product.rehydrate>[0]> = {}) =>
  Product.rehydrate({
    id: 'p1',
    businessId: 'b1',
    name: 'Casco urbano',
    description: 'Casco liviano',
    sku: 'CASCO-URB',
    priceAmount: 45000,
    currency: 'ARS',
    stock: 12,
    active: true,
    ...overrides,
  });

describe('catalog', () => {
  it('rejects a price that is not a whole peso amount', () => {
    expect(() =>
      Product.create({
        id: 'p1',
        businessId: 'b1',
        name: 'Casco',
        description: '',
        sku: 'CASCO',
        priceAmount: 10.5,
        currency: 'ARS',
        stock: 1,
        active: true,
      }),
    ).toThrow(DomainError);
  });

  it('finds a product from a plural query and refuses to guess between bikes', () => {
    const bikes = [
      product(),
      product({ id: 'p2', name: 'Bicicleta urbana rodado 28', sku: 'BICI-U28', description: 'Cuadro de acero' }),
      product({ id: 'p3', name: 'Bicicleta plegable', sku: 'BICI-PLEG', description: 'Rodado 20' }),
    ];
    expect(searchCatalog(bikes, 'cascos').map((item) => item.sku)).toEqual(['CASCO-URB']);
    expect(resolveProduct(bikes, 'bicicleta').kind).toBe('many');
    expect(resolveProduct(bikes, 'CASCO-URB').kind).toBe('one');
  });
});

describe('orders', () => {
  it('totals the lines and blocks an illegal status jump', () => {
    const order = Order.create({
      id: 'o1',
      businessId: 'b1',
      customerId: 'c1',
      conversationId: null,
      sourceMessageId: null,
      status: 'pending',
      currency: 'ARS',
      notes: null,
      createdAt: new Date('2026-12-02T12:00:00Z'),
      items: [
        {
          id: 'i1',
          productId: 'p1',
          productName: 'Casco urbano',
          sku: 'CASCO-URB',
          quantity: 2,
          unitPriceAmount: 45000,
        },
      ],
    });
    expect(order.totalAmount).toBe(90000);
    order.transitionTo('confirmed');
    expect(() => order.transitionTo('pending')).toThrow(DomainError);
  });
});

describe('slots', () => {
  it('is bookable only while there is capacity in the future', () => {
    const now = new Date('2026-12-02T12:00:00Z');
    const slot = AppointmentSlot.rehydrate({
      id: 's1',
      businessId: 'b1',
      serviceName: 'Revisión de frenos',
      startsAt: new Date('2026-12-03T13:00:00Z'),
      endsAt: new Date('2026-12-03T13:30:00Z'),
      capacity: 1,
      bookedCount: 1,
    });
    expect(slot.isBookableAt(now)).toBe(false);
  });
});

describe('money and time', () => {
  it('formats pesos and converts Rosario wall time to UTC', () => {
    expect(formatArs(45000).replace(/\s/g, '')).toContain('45.000');
    const utc = zonedTimeToUtc(
      { year: 2026, month: 6, day: 15, hour: 10, minute: 0 },
      'America/Argentina/Buenos_Aires',
    );
    expect(utc.toISOString()).toBe('2026-06-15T13:00:00.000Z');
  });
});
