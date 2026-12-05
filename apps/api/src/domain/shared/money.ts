const ars = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

/** Whole Argentine pesos. This catalog does not use centavos. */
export function formatArs(amount: number): string {
  return ars.format(amount);
}

export function assertWholePesos(amount: number, field: string): void {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error(`${field} must be a non-negative integer amount in pesos`);
  }
}
