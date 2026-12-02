export const MAX_DELIVERY_ATTEMPTS = 3;

/**
 * `attempts` is how many times the handler has already run, including the failure
 * we are deciding on. The first failure is attempts = 1.
 */
export function decideDisposition(attempts: number): 'retry' | 'dead' {
  if (!Number.isInteger(attempts) || attempts < 1) return 'retry';
  return attempts >= MAX_DELIVERY_ATTEMPTS ? 'dead' : 'retry';
}

export function readAttempts(headers: Record<string, unknown> | undefined): number {
  const raw = headers?.['x-attempts'];
  const value = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : 1;
  if (!Number.isInteger(value) || value < 1) return 1;
  return value;
}
