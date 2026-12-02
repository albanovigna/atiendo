import { Product } from '../../src/domain/catalog/product.js';
import { Business } from '../../src/domain/identity/business.js';
import { AppointmentSlot } from '../../src/domain/scheduling/appointment.js';
import { Clock } from '../../src/application/ports/clock.js';
import { IdGenerator } from '../../src/application/ports/id-generator.js';
import { Memory } from './memory.js';

export class FixedClock extends Clock {
  constructor(private current: Date) {
    super();
  }
  now(): Date {
    return this.current;
  }
}

export class SeqIds extends IdGenerator {
  private n = 0;
  next(): string {
    this.n += 1;
    return `00000000-0000-4000-8000-${String(this.n).padStart(12, '0')}`;
  }
}

export function seedShop(memory: Memory, now: Date): { business: Business } {
  const business = Business.rehydrate({
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Bicicletería Sur',
    slug: 'bicicleteria-sur',
    description: 'Venta y taller de bicicletas urbanas en Rosario.',
    city: 'Rosario',
    address: 'Av. Pellegrini 1234, Rosario',
    timezone: 'America/Argentina/Buenos_Aires',
  });
  memory.businesses.push(business);
  const products = [
    ['p-casco', 'Casco urbano', 'CASCO-URB', 45000, 12, 'Casco liviano'],
    ['p-bici', 'Bicicleta urbana rodado 28', 'BICI-U28', 850000, 4, 'Cuadro de acero'],
    ['p-nino', 'Bicicleta infantil rodado 16', 'BICI-N16', 320000, 0, 'Con rueditas'],
    ['p-luz', 'Luz delantera USB', 'LUZ-DEL', 18000, 20, 'Recargable'],
  ] as const;
  for (const [id, name, sku, price, stock, description] of products) {
    memory.products.push(
      Product.rehydrate({
        id,
        businessId: business.id,
        name,
        description,
        sku,
        priceAmount: price,
        currency: 'ARS',
        stock,
        active: true,
      }),
    );
  }
  memory.slots.push(
    AppointmentSlot.rehydrate({
      id: 'slot-1',
      businessId: business.id,
      serviceName: 'Revisión de frenos',
      startsAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      endsAt: new Date(now.getTime() + 25 * 60 * 60 * 1000),
      capacity: 1,
      bookedCount: 0,
    }),
    AppointmentSlot.rehydrate({
      id: 'slot-2',
      businessId: business.id,
      serviceName: 'Revisión de frenos',
      startsAt: new Date(now.getTime() + 48 * 60 * 60 * 1000),
      endsAt: new Date(now.getTime() + 49 * 60 * 60 * 1000),
      capacity: 1,
      bookedCount: 0,
    }),
    AppointmentSlot.rehydrate({
      id: 'slot-3',
      businessId: business.id,
      serviceName: 'Service de transmisión',
      startsAt: new Date(now.getTime() + 26 * 60 * 60 * 1000),
      endsAt: new Date(now.getTime() + 27 * 60 * 60 * 1000),
      capacity: 1,
      bookedCount: 0,
    }),
  );
  return { business };
}
