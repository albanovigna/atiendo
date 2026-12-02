import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { addLocalDays, weekdayIndex, zonedTimeToUtc } from '../src/domain/shared/time.js';

const BUSINESS_ID = '11111111-1111-4111-8111-111111111111';
const TIMEZONE = 'America/Argentina/Buenos_Aires';

const PRODUCTS = [
  {
    id: '22222222-2222-4222-8222-222222222201',
    sku: 'BICI-U28',
    name: 'Bicicleta urbana rodado 28',
    description: 'Cuadro de acero, cambios Shimano, para la ciudad.',
    priceAmount: 850000,
    stock: 4,
  },
  {
    id: '22222222-2222-4222-8222-222222222202',
    sku: 'BICI-PLEG',
    name: 'Bicicleta plegable',
    description: 'Entra en un departamento. Rodado 20.',
    priceAmount: 620000,
    stock: 2,
  },
  {
    id: '22222222-2222-4222-8222-222222222203',
    sku: 'BICI-N16',
    name: 'Bicicleta infantil rodado 16',
    description: 'Con rueditas. Hoy está agotada, para probar el stock en cero.',
    priceAmount: 320000,
    stock: 0,
  },
  {
    id: '22222222-2222-4222-8222-222222222204',
    sku: 'CASCO-URB',
    name: 'Casco urbano',
    description: 'Casco liviano con visera, talle regulable.',
    priceAmount: 45000,
    stock: 12,
  },
  {
    id: '22222222-2222-4222-8222-222222222205',
    sku: 'LUZ-DEL',
    name: 'Luz delantera USB',
    description: 'Recargable, se ve de noche en avenida.',
    priceAmount: 18000,
    stock: 20,
  },
  {
    id: '22222222-2222-4222-8222-222222222206',
    sku: 'CAM-700',
    name: 'Cámara 700x35',
    description: 'Cámara con válvula presta.',
    priceAmount: 8000,
    stock: 30,
  },
  {
    id: '22222222-2222-4222-8222-222222222207',
    sku: 'LUB-CAD',
    name: 'Lubricante de cadena',
    description: 'Gotero para días húmedos.',
    priceAmount: 6500,
    stock: 15,
  },
];

const SERVICES = [
  { name: 'Service de transmisión', minutes: 60, hours: [9, 11] },
  { name: 'Revisión de frenos', minutes: 30, hours: [10, 16] },
  { name: 'Armado de bicicleta', minutes: 90, hours: [15] },
];

const databaseUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to seed.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

async function main(): Promise<void> {
  await prisma.business.upsert({
    where: { slug: 'bicicleteria-sur' },
    update: {
      name: 'Bicicletería Sur',
      description: 'Venta y taller de bicicletas urbanas en Rosario. Service, frenos y armado.',
      city: 'Rosario',
      address: 'Av. Pellegrini 1234, Rosario',
      timezone: TIMEZONE,
    },
    create: {
      id: BUSINESS_ID,
      slug: 'bicicleteria-sur',
      name: 'Bicicletería Sur',
      description: 'Venta y taller de bicicletas urbanas en Rosario. Service, frenos y armado.',
      city: 'Rosario',
      address: 'Av. Pellegrini 1234, Rosario',
      timezone: TIMEZONE,
    },
  });

  for (const product of PRODUCTS) {
    await prisma.product.upsert({
      where: { businessId_sku: { businessId: BUSINESS_ID, sku: product.sku } },
      update: {
        name: product.name,
        description: product.description,
      },
      create: {
        id: product.id,
        businessId: BUSINESS_ID,
        sku: product.sku,
        name: product.name,
        description: product.description,
        priceAmount: product.priceAmount,
        currency: 'ARS',
        stock: product.stock,
        active: true,
      },
    });
  }

  const now = new Date();
  for (let day = 1; day <= 6; day += 1) {
    const local = addLocalDays(now, day, TIMEZONE);
    if (weekdayIndex(local) === 0) continue;
    for (const service of SERVICES) {
      for (const hour of service.hours) {
        const startsAt = zonedTimeToUtc({ ...local, hour, minute: 0 }, TIMEZONE);
        if (startsAt.getTime() <= now.getTime()) continue;
        const endsAt = new Date(startsAt.getTime() + service.minutes * 60_000);
        const existing = await prisma.appointmentSlot.findFirst({
          where: { businessId: BUSINESS_ID, serviceName: service.name, startsAt },
        });
        if (existing) continue;
        await prisma.appointmentSlot.create({
          data: {
            id: randomUUID(),
            businessId: BUSINESS_ID,
            serviceName: service.name,
            startsAt,
            endsAt,
            capacity: 1,
            bookedCount: 0,
          },
        });
      }
    }
  }

  const products = await prisma.product.count({ where: { businessId: BUSINESS_ID } });
  const slots = await prisma.appointmentSlot.count({ where: { businessId: BUSINESS_ID, startsAt: { gt: now } } });
  console.log(`Seed listo: Bicicletería Sur, ${products} productos, ${slots} turnos futuros.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
