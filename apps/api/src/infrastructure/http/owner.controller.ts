import { Body, Controller, Get, Inject, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { ListProductsUseCase, UpsertProductUseCase } from '../../application/catalog/catalog.use-cases.js';
import {
  GetConversationUseCase,
  ListConversationsUseCase,
  PostOwnerMessageUseCase,
} from '../../application/conversations/conversation.use-cases.js';
import { BusinessRepository } from '../../application/ports/repositories.js';
import { ListOrdersUseCase, UpdateOrderStatusUseCase } from '../../application/sales/sales.use-cases.js';
import {
  CancelAppointmentUseCase,
  ListAppointmentsUseCase,
} from '../../application/scheduling/scheduling.use-cases.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { OwnerGuard } from './owner.guard.js';

const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).default(''),
  sku: z.string().trim().min(2).max(32),
  priceAmount: z.coerce.number().int().nonnegative(),
  stock: z.coerce.number().int().nonnegative(),
  active: z.boolean().default(true),
});

const orderStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'cancelled']),
});

const replySchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

@Controller('owner')
@UseGuards(OwnerGuard)
export class OwnerController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly businesses: BusinessRepository,
    private readonly products: ListProductsUseCase,
    private readonly upsertProduct: UpsertProductUseCase,
    private readonly conversations: ListConversationsUseCase,
    private readonly conversation: GetConversationUseCase,
    private readonly ownerReply: PostOwnerMessageUseCase,
    private readonly orders: ListOrdersUseCase,
    private readonly updateOrder: UpdateOrderStatusUseCase,
    private readonly appointments: ListAppointmentsUseCase,
    private readonly cancelAppointment: CancelAppointmentUseCase,
  ) {}

  @Get('business')
  async business() {
    const found = await this.demoBusiness();
    return {
      id: found.id,
      slug: found.slug,
      name: found.name,
      description: found.description,
      city: found.city,
      address: found.address,
      timezone: found.timezone,
    };
  }

  @Get('products')
  async listProducts() {
    const business = await this.demoBusiness();
    return this.products.execute(business.id);
  }

  @Post('products')
  async createProduct(@Body() body: unknown) {
    const business = await this.demoBusiness();
    const input = productSchema.parse(body);
    return this.upsertProduct.execute({ businessId: business.id, ...input });
  }

  @Patch('products/:id')
  async patchProduct(@Param('id') id: string, @Body() body: unknown) {
    const business = await this.demoBusiness();
    const input = productSchema.parse(body);
    return this.upsertProduct.execute({ businessId: business.id, id, ...input });
  }

  @Get('conversations')
  async listConversations() {
    const business = await this.demoBusiness();
    const rows = await this.conversations.execute(business.id);
    return rows.map((row) => ({
      ...row,
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  @Get('conversations/:id')
  async getConversation(@Param('id') id: string) {
    const business = await this.demoBusiness();
    const conversation = await this.conversation.execute(id, { includeInternal: true });
    if (!conversation || conversation.businessId !== business.id) throw new Error('conversation_not_found');
    return conversation;
  }

  @Post('conversations/:id/messages')
  async reply(@Param('id') id: string, @Body() body: unknown) {
    const business = await this.demoBusiness();
    const conversation = await this.conversation.execute(id);
    if (!conversation || conversation.businessId !== business.id) throw new Error('conversation_not_found');
    const input = replySchema.parse(body);
    await this.ownerReply.execute(id, input.content);
    return this.conversation.execute(id, { includeInternal: true });
  }

  @Get('orders')
  async listOrders() {
    const business = await this.demoBusiness();
    const rows = await this.orders.execute(business.id);
    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  }

  @Patch('orders/:id')
  async patchOrder(@Param('id') id: string, @Body() body: unknown) {
    const business = await this.demoBusiness();
    const input = orderStatusSchema.parse(body);
    const order = await this.updateOrder.execute(business.id, id, input.status);
    return { ...order, createdAt: order.createdAt.toISOString() };
  }

  @Get('appointments')
  async listAppointments() {
    const business = await this.demoBusiness();
    const rows = await this.appointments.execute(business.id);
    return rows.map((row) => ({
      ...row,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    }));
  }

  @Patch('appointments/:id')
  async patchAppointment(@Param('id') id: string) {
    const business = await this.demoBusiness();
    const appointment = await this.cancelAppointment.execute(business.id, id);
    return {
      ...appointment,
      startsAt: appointment.startsAt.toISOString(),
      endsAt: appointment.endsAt.toISOString(),
      createdAt: appointment.createdAt.toISOString(),
    };
  }

  private async demoBusiness() {
    const business = await this.businesses.findBySlug(this.config.demoBusinessSlug);
    if (!business) throw new Error('business_not_found');
    return business;
  }
}
