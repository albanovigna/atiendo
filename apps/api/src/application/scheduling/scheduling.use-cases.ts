import { Injectable } from '@nestjs/common';
import { meaningfulTokens, tokenMatches, normalizeText } from '../../domain/shared/text.js';
import { formatSlotLabel } from '../../domain/shared/time.js';
import { Appointment } from '../../domain/scheduling/appointment.js';
import type { AppointmentSlot } from '../../domain/scheduling/appointment.js';
import { Clock } from '../ports/clock.js';
import { EventBus } from '../ports/event-bus.js';
import { IdGenerator } from '../ports/id-generator.js';
import {
  AppointmentRepository,
  BusinessRepository,
  type AppointmentView,
} from '../ports/repositories.js';

export type SlotView = {
  id: string;
  serviceName: string;
  startsAt: string;
  endsAt: string;
  label: string;
};

@Injectable()
export class ListAppointmentSlotsUseCase {
  constructor(
    private readonly appointments: AppointmentRepository,
    private readonly businesses: BusinessRepository,
    private readonly clock: Clock,
  ) {}

  async execute(businessId: string, serviceQuery?: string): Promise<{ service: string | null; slots: SlotView[] }> {
    const business = await this.businesses.findById(businessId);
    const timezone = business?.timezone ?? 'America/Argentina/Buenos_Aires';
    const now = this.clock.now();
    const slots = (await this.appointments.listSlots(businessId))
      .filter((slot) => slot.isBookableAt(now))
      .filter((slot) => matchesService(slot, serviceQuery))
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
      .slice(0, 8);

    const service = serviceQuery?.trim()
      ? slots[0]?.serviceName ?? serviceQuery.trim()
      : null;

    return {
      service,
      slots: slots.map((slot) => ({
        id: slot.id,
        serviceName: slot.serviceName,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
        label: formatSlotLabel(slot.startsAt, timezone),
      })),
    };
  }
}

function matchesService(slot: AppointmentSlot, serviceQuery?: string): boolean {
  if (!serviceQuery?.trim()) return true;
  const tokens = meaningfulTokens(serviceQuery);
  if (tokens.length === 0) return true;
  const haystack = normalizeText(slot.serviceName);
  return tokens.every((token) => tokenMatches(haystack, token));
}

export type BookAppointmentInput = {
  businessId: string;
  customerId: string;
  customerName: string;
  conversationId: string | null;
  sourceMessageId: string | null;
  slotId?: string;
  serviceQuery?: string;
  notes?: string | null;
};

export type BookAppointmentResult =
  | { ok: true; appointment: AppointmentView & { label: string; customerName: string } }
  | { ok: false; code: string; message: string };

@Injectable()
export class BookAppointmentUseCase {
  constructor(
    private readonly appointments: AppointmentRepository,
    private readonly businesses: BusinessRepository,
    private readonly events: EventBus,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: BookAppointmentInput): Promise<BookAppointmentResult> {
    if (input.sourceMessageId) {
      const existing = await this.appointments.findBySourceMessage(input.sourceMessageId);
      if (existing) return { ok: true, appointment: await this.decorate(input.businessId, existing, input.customerName) };
    }

    const now = this.clock.now();
    const available = (await this.appointments.listSlots(input.businessId))
      .filter((item) => item.isBookableAt(now))
      .filter((item) => (input.slotId ? true : matchesService(item, input.serviceQuery)))
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    const slot = input.slotId ? available.find((item) => item.id === input.slotId) : available[0];
    if (!slot) {
      return {
        ok: false,
        code: 'slot_unavailable',
        message: 'No quedan turnos libres para ese pedido.',
      };
    }

    const appointment = Appointment.create({
      id: this.ids.next(),
      businessId: input.businessId,
      customerId: input.customerId,
      conversationId: input.conversationId,
      sourceMessageId: input.sourceMessageId,
      slotId: slot.id,
      serviceName: slot.serviceName,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      status: 'booked',
      notes: input.notes ?? null,
      createdAt: now,
    });

    const booked = await this.appointments.book({ appointment });
    if (!booked.ok) {
      if (booked.code === 'duplicate' && booked.existing) {
        return { ok: true, appointment: await this.decorate(input.businessId, booked.existing, input.customerName) };
      }
      return { ok: false, code: booked.code, message: booked.message };
    }

    await this.events.publish({
      type: 'appointment.booked',
      occurredAt: this.clock.now().toISOString(),
      payload: {
        appointmentId: booked.appointment.id,
        businessId: input.businessId,
        conversationId: input.conversationId,
        startsAt: booked.appointment.startsAt.toISOString(),
        serviceName: booked.appointment.serviceName,
      },
    });

    return {
      ok: true,
      appointment: await this.decorate(input.businessId, booked.appointment, input.customerName),
    };
  }

  private async decorate(
    businessId: string,
    appointment: AppointmentView,
    customerName: string,
  ): Promise<AppointmentView & { label: string; customerName: string }> {
    const business = await this.businesses.findById(businessId);
    return {
      ...appointment,
      customerName: appointment.customerName || customerName,
      label: formatSlotLabel(appointment.startsAt, business?.timezone ?? 'America/Argentina/Buenos_Aires'),
    };
  }
}

@Injectable()
export class ListAppointmentsUseCase {
  constructor(private readonly appointments: AppointmentRepository) {}

  execute(businessId: string): Promise<AppointmentView[]> {
    return this.appointments.listForBusiness(businessId);
  }
}

@Injectable()
export class CancelAppointmentUseCase {
  constructor(
    private readonly appointments: AppointmentRepository,
    private readonly events: EventBus,
    private readonly clock: Clock,
  ) {}

  async execute(businessId: string, appointmentId: string): Promise<AppointmentView> {
    const current = await this.appointments.findById(appointmentId);
    if (!current || current.businessId !== businessId) throw new Error('appointment_not_found');
    const appointment = Appointment.rehydrate({
      id: current.id,
      businessId: current.businessId,
      customerId: current.customerId,
      conversationId: current.conversationId,
      sourceMessageId: null,
      slotId: current.slotId,
      serviceName: current.serviceName,
      startsAt: current.startsAt,
      endsAt: current.endsAt,
      status: current.status,
      notes: current.notes,
      createdAt: current.createdAt,
    });
    const wasBooked = appointment.status === 'booked';
    appointment.cancel();
    if (wasBooked) {
      await this.appointments.cancel(appointment);
      await this.events.publish({
        type: 'appointment.cancelled',
        occurredAt: this.clock.now().toISOString(),
        payload: { appointmentId: appointment.id, businessId },
      });
    }
    const updated = await this.appointments.findById(appointment.id);
    if (!updated) throw new Error('appointment_not_found');
    return updated;
  }
}
