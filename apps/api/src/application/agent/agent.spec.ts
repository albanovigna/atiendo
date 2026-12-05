import { describe, expect, it } from 'vitest';
import { FakeLlm } from '../../infrastructure/llm/fake-llm.js';
import { ToolExecutor } from './tool-executor.js';
import { AgentOrchestrator } from './agent-orchestrator.js';
import { SearchProductsUseCase } from '../catalog/catalog.use-cases.js';
import {
  GetConversationUseCase,
  ReceiveCustomerMessageUseCase,
  StartConversationUseCase,
} from '../conversations/conversation.use-cases.js';
import { HandoffConversationUseCase } from '../conversations/handoff.use-case.js';
import { ProcessInboundMessageUseCase } from '../conversations/process-inbound.use-case.js';
import { CreateOrderUseCase, UpdateOrderStatusUseCase } from '../sales/sales.use-cases.js';
import { BookAppointmentUseCase, ListAppointmentSlotsUseCase } from '../scheduling/scheduling.use-cases.js';
import {
  Memory,
  MemoryAppointments,
  MemoryBusinesses,
  MemoryConversations,
  MemoryCustomers,
  MemoryEvents,
  MemoryOrders,
  MemoryProducts,
  MemoryQueue,
} from '../../../test/support/memory.js';
import { FixedClock, SeqIds, seedShop } from '../../../test/support/shop.js';

function harness() {
  const now = new Date('2026-12-02T15:00:00.000Z');
  const memory = new Memory();
  const clock = new FixedClock(now);
  const ids = new SeqIds();
  seedShop(memory, now);
  const businesses = new MemoryBusinesses(memory);
  const customers = new MemoryCustomers(memory);
  const products = new MemoryProducts(memory);
  const conversations = new MemoryConversations(memory);
  const orders = new MemoryOrders(memory);
  const appointments = new MemoryAppointments(memory);
  const events = new MemoryEvents(memory);
  const queue = new MemoryQueue(memory);
  const tools = new ToolExecutor(
    new SearchProductsUseCase(products),
    new CreateOrderUseCase(products, orders, events, ids, clock),
    new ListAppointmentSlotsUseCase(appointments, businesses, clock),
    new BookAppointmentUseCase(appointments, businesses, events, ids, clock),
    new HandoffConversationUseCase(conversations, events, clock),
  );
  const process = new ProcessInboundMessageUseCase(
    conversations,
    businesses,
    customers,
    new AgentOrchestrator(new FakeLlm(), tools),
    ids,
    clock,
  );
  const start = new StartConversationUseCase(businesses, customers, conversations, ids, clock);
  const receive = new ReceiveCustomerMessageUseCase(conversations, queue, ids, clock);
  const read = new GetConversationUseCase(businesses, customers, conversations);
  const updateOrder = new UpdateOrderStatusUseCase(orders, events, clock);
  return { memory, products, start, receive, process, read, queue, updateOrder };
}

async function say(app: ReturnType<typeof harness>, conversationId: string, content: string) {
  await app.receive.execute(conversationId, content);
  const job = app.memory.jobs.at(-1);
  if (!job) throw new Error('message was not queued');
  await app.process.execute(job.conversationId, job.messageId);
  const detail = await app.read.execute(conversationId);
  return detail?.messages.filter((message) => message.role === 'assistant').at(-1)?.content ?? '';
}

describe('agent with the fake model', () => {
  it('answers a stock question from the catalog, then takes the order', async () => {
    const app = harness();
    const conversation = await app.start.execute({ slug: 'bicicleteria-sur', customerName: 'Lucía' });
    const stock = await say(app, conversation.id, '¿Tienen cascos?');
    expect(stock).toContain('Casco urbano');
    expect(stock.replace(/\s/g, '')).toContain('45.000');

    const ordered = await say(app, conversation.id, 'Dale, quiero uno');
    expect(ordered).toContain('pedido');
    expect(ordered).toContain('Lucía');
    expect(app.memory.orders).toHaveLength(1);
    expect(app.memory.orders[0]?.totalAmount).toBe(45000);
    expect(app.memory.products.find((item) => item.sku === 'CASCO-URB')?.stock).toBe(11);
    expect(app.memory.events.some((event) => event.type === 'order.created')).toBe(true);
  });

  it('books the first brake-service slot the customer picks', async () => {
    const app = harness();
    const conversation = await app.start.execute({ slug: 'bicicleteria-sur', customerName: 'Mateo' });
    const listed = await say(app, conversation.id, '¿Qué turnos hay para revisión de frenos?');
    expect(listed).toContain('Revisión de frenos');
    const booked = await say(app, conversation.id, 'Reservame el primero');
    expect(booked).toContain('Quedó reservado');
    expect(app.memory.appointments).toHaveLength(1);
    expect(app.memory.appointments[0]?.serviceName).toBe('Revisión de frenos');
    expect(app.memory.events.some((event) => event.type === 'appointment.booked')).toBe(true);
  });

  it('hands the chat to a person and does not keep answering', async () => {
    const app = harness();
    const conversation = await app.start.execute({ slug: 'bicicleteria-sur', customerName: 'Sofía' });
    const reply = await say(app, conversation.id, 'Pasame con una persona');
    expect(reply).toContain('alguien del local');
    const jobsBefore = app.memory.jobs.length;
    const accepted = await app.receive.execute(conversation.id, '¿Siguen ahí?');
    expect(accepted.reason).toBe('handed_off');
    expect(app.memory.jobs).toHaveLength(jobsBefore);
    const detail = await app.read.execute(conversation.id);
    expect(detail?.status).toBe('handed_off');
  });

  it('refuses to sell a product that is out of stock and restores stock when an order is cancelled', async () => {
    const app = harness();
    const conversation = await app.start.execute({ slug: 'bicicleteria-sur', customerName: 'Nina' });
    const reply = await say(app, conversation.id, 'Quiero comprar la bicicleta infantil');
    expect(reply.toLowerCase()).toContain('agotad');
    expect(app.memory.orders).toHaveLength(0);

    await say(app, conversation.id, 'Quiero comprar un casco urbano');
    const order = app.memory.orders[0];
    expect(order).toBeDefined();
    await app.updateOrder.execute(order!.businessId, order!.id, 'cancelled');
    expect(app.memory.products.find((item) => item.sku === 'CASCO-URB')?.stock).toBe(12);
    expect(app.memory.orders[0]?.status).toBe('cancelled');
  });
});
