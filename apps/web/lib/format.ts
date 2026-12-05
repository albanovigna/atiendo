const pesos = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

const when = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatPesos(amount: number): string {
  return pesos.format(amount);
}

export function formatWhen(iso: string): string {
  return when.format(new Date(iso));
}

export const orderStatusLabel: Record<string, string> = {
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  cancelled: 'Cancelado',
};

export const appointmentStatusLabel: Record<string, string> = {
  booked: 'Reservado',
  cancelled: 'Cancelado',
};

export const conversationStatusLabel: Record<string, string> = {
  open: 'Con el agente',
  handed_off: 'Con una persona',
  closed: 'Cerrada',
};

export const toolLabel: Record<string, string> = {
  search_products: 'Revisó el catálogo',
  create_order: 'Armó un pedido',
  list_appointment_slots: 'Miró los turnos',
  book_appointment: 'Reservó un turno',
  handoff_to_human: 'Pasó la conversación',
};
