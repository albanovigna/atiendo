import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { Order } from '../src/domain/sales/order.js';
import { PrismaOrderRepository } from '../src/infrastructure/persistence/prisma.repositories.js';
import { PrismaService } from '../src/infrastructure/persistence/prisma.service.js';

const databaseUrl = process.env.DATABASE_URL;
const describeIfDb = databaseUrl ? describe : describe.skip;

describeIfDb('order repository against PostgreSQL', () => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl ?? 'postgresql://unused' }) });
  const orders = new PrismaOrderRepository(prisma as unknown as PrismaService);
  const businessId = randomUUID();
  const customerId = randomUUID();
  const productId = randomUUID();

  afterAll(async () => {
    await prisma.orderItem.deleteMany({ where: { product: { businessId } } });
    await prisma.order.deleteMany({ where: { businessId } });
    await prisma.business.deleteMany({ where: { id: businessId } });
    await prisma.$disconnect();
  });

  it('decrements stock in the same transaction as the order', async () => {
    await prisma.business.create({
      data: {
        id: businessId,
        name: 'Test',
        slug: `test-${businessId}`,
        description: 'test',
        city: 'Rosario',
        address: 'test',
        timezone: 'America/Argentina/Buenos_Aires',
      },
    });
    await prisma.customer.create({
      data: {
        id: customerId,
        businessId,
        name: 'Cliente',
        channel: 'web',
      },
    });
    await prisma.product.create({
      data: {
        id: productId,
        businessId,
        name: 'Casco',
        description: '',
        sku: 'CASCO',
        priceAmount: 1000,
        stock: 1,
        currency: 'ARS',
      },
    });

    const order = Order.create({
      id: randomUUID(),
      businessId,
      customerId,
      conversationId: null,
      sourceMessageId: randomUUID(),
      status: 'pending',
      currency: 'ARS',
      notes: null,
      createdAt: new Date(),
      items: [
        {
          id: randomUUID(),
          productId,
          productName: 'Casco',
          sku: 'CASCO',
          quantity: 1,
          unitPriceAmount: 1000,
        },
      ],
    });

    const placed = await orders.place({ order, lines: [{ productId, quantity: 1 }] });
    expect(placed.ok).toBe(true);
    const product = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
    expect(product.stock).toBe(0);

    const again = Order.create({
      ...order.toProps(),
      id: randomUUID(),
      sourceMessageId: randomUUID(),
      items: order.items.map((item) => ({ ...item, id: randomUUID() })),
    });
    const rejected = await orders.place({ order: again, lines: [{ productId, quantity: 1 }] });
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.code).toBe('insufficient_stock');
  });
});
