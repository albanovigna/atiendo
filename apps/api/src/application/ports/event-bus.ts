export type DomainEvent =
  | {
      type: 'order.created';
      occurredAt: string;
      payload: {
        orderId: string;
        businessId: string;
        conversationId: string | null;
        totalAmount: number;
      };
    }
  | {
      type: 'order.cancelled';
      occurredAt: string;
      payload: { orderId: string; businessId: string };
    }
  | {
      type: 'appointment.booked';
      occurredAt: string;
      payload: {
        appointmentId: string;
        businessId: string;
        conversationId: string | null;
        startsAt: string;
        serviceName: string;
      };
    }
  | {
      type: 'appointment.cancelled';
      occurredAt: string;
      payload: { appointmentId: string; businessId: string };
    }
  | {
      type: 'conversation.handed_off';
      occurredAt: string;
      payload: { conversationId: string; businessId: string; reason: string };
    };

export abstract class EventBus {
  abstract publish(event: DomainEvent): Promise<void>;
}
