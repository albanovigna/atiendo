import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { SearchProductsUseCase } from '../catalog/catalog.use-cases.js';
import { HandoffConversationUseCase } from '../conversations/handoff.use-case.js';
import { CreateOrderUseCase } from '../sales/sales.use-cases.js';
import { BookAppointmentUseCase, ListAppointmentSlotsUseCase } from '../scheduling/scheduling.use-cases.js';

export type ToolContext = {
  businessId: string;
  customerId: string;
  customerName: string;
  conversationId: string | null;
  sourceMessageId: string;
};

const searchSchema = z.object({ query: z.string().min(1) });
const orderSchema = z.object({
  items: z
    .array(z.object({ productQuery: z.string().min(1), quantity: z.coerce.number().int().positive().max(99) }))
    .min(1),
  notes: z.string().nullish(),
});
const slotsSchema = z.object({ service: z.string().nullish() });
const bookSchema = z.object({
  slotId: z.string().nullish(),
  service: z.string().nullish(),
  notes: z.string().nullish(),
});
const handoffSchema = z.object({ reason: z.string().min(1) });

@Injectable()
export class ToolExecutor {
  constructor(
    private readonly search: SearchProductsUseCase,
    private readonly orders: CreateOrderUseCase,
    private readonly slots: ListAppointmentSlotsUseCase,
    private readonly booking: BookAppointmentUseCase,
    private readonly handoff: HandoffConversationUseCase,
  ) {}

  async execute(name: string, args: Record<string, unknown>, context: ToolContext): Promise<unknown> {
    try {
      switch (name) {
        case 'search_products': {
          const input = searchSchema.parse(args);
          const products = await this.search.execute(context.businessId, input.query);
          return { ok: true, products };
        }
        case 'create_order': {
          const input = orderSchema.parse(args);
          return this.orders.execute({
            businessId: context.businessId,
            customerId: context.customerId,
            customerName: context.customerName,
            conversationId: context.conversationId,
            sourceMessageId: context.sourceMessageId,
            items: input.items,
            notes: input.notes,
          });
        }
        case 'list_appointment_slots': {
          const input = slotsSchema.parse(args);
          const listed = await this.slots.execute(context.businessId, input.service ?? undefined);
          return { ok: true, ...listed };
        }
        case 'book_appointment': {
          const input = bookSchema.parse(args);
          return this.booking.execute({
            businessId: context.businessId,
            customerId: context.customerId,
            customerName: context.customerName,
            conversationId: context.conversationId,
            sourceMessageId: context.sourceMessageId,
            slotId: input.slotId ?? undefined,
            serviceQuery: input.service ?? undefined,
            notes: input.notes,
          });
        }
        case 'handoff_to_human': {
          const input = handoffSchema.parse(args);
          if (!context.conversationId) {
            return { ok: false, code: 'no_conversation', message: 'Para pasar con una persona hace falta una conversación.' };
          }
          const result = await this.handoff.execute(context.conversationId, input.reason);
          return { ok: true, ...result, reason: input.reason };
        }
        default:
          return { ok: false, code: 'unknown_tool', message: `No existe la herramienta ${name}.` };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No pude ejecutar la herramienta.';
      return { ok: false, code: 'invalid_arguments', message };
    }
  }
}
