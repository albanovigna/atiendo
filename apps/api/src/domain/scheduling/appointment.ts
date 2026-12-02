import { DomainError } from '../shared/domain-error.js';

export type AppointmentStatus = 'booked' | 'cancelled';

export type AppointmentSlotProps = {
  id: string;
  businessId: string;
  serviceName: string;
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  bookedCount: number;
};

export class AppointmentSlot {
  private constructor(private readonly props: AppointmentSlotProps) {}

  static rehydrate(props: AppointmentSlotProps): AppointmentSlot {
    return new AppointmentSlot(props);
  }

  get id(): string {
    return this.props.id;
  }

  get serviceName(): string {
    return this.props.serviceName;
  }

  get startsAt(): Date {
    return this.props.startsAt;
  }

  get endsAt(): Date {
    return this.props.endsAt;
  }

  get capacity(): number {
    return this.props.capacity;
  }

  get bookedCount(): number {
    return this.props.bookedCount;
  }

  get businessId(): string {
    return this.props.businessId;
  }

  hasCapacity(): boolean {
    return this.props.bookedCount < this.props.capacity;
  }

  isBookableAt(now: Date): boolean {
    return this.hasCapacity() && this.props.startsAt.getTime() > now.getTime();
  }

  toProps(): AppointmentSlotProps {
    return { ...this.props };
  }
}

export type AppointmentProps = {
  id: string;
  businessId: string;
  customerId: string;
  conversationId: string | null;
  sourceMessageId: string | null;
  slotId: string;
  serviceName: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  notes: string | null;
  createdAt: Date;
};

export class Appointment {
  private constructor(private props: AppointmentProps) {}

  static create(props: AppointmentProps): Appointment {
    if (props.endsAt.getTime() <= props.startsAt.getTime()) {
      throw new DomainError('invalid_slot', 'El turno termina antes de empezar.');
    }
    return new Appointment({ ...props, notes: props.notes?.trim() || null });
  }

  static rehydrate(props: AppointmentProps): Appointment {
    return new Appointment(props);
  }

  get id(): string {
    return this.props.id;
  }

  get businessId(): string {
    return this.props.businessId;
  }

  get customerId(): string {
    return this.props.customerId;
  }

  get slotId(): string {
    return this.props.slotId;
  }

  get serviceName(): string {
    return this.props.serviceName;
  }

  get startsAt(): Date {
    return this.props.startsAt;
  }

  get endsAt(): Date {
    return this.props.endsAt;
  }

  get status(): AppointmentStatus {
    return this.props.status;
  }

  get conversationId(): string | null {
    return this.props.conversationId;
  }

  get sourceMessageId(): string | null {
    return this.props.sourceMessageId;
  }

  get notes(): string | null {
    return this.props.notes;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  cancel(): void {
    if (this.props.status === 'cancelled') return;
    if (this.props.status !== 'booked') {
      throw new DomainError('invalid_appointment_transition', 'Ese turno no se puede cancelar.');
    }
    this.props.status = 'cancelled';
  }

  toProps(): AppointmentProps {
    return { ...this.props };
  }
}
