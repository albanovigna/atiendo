export class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 500,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function isWakingError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 503 || error.status === 502 || error.status === 504);
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/backend/${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    cache: 'no-store',
  });
  const text = await response.text();
  const body = text ? (JSON.parse(text) as { error?: string }) : {};
  if (!response.ok) {
    throw new ApiError(body.error ?? 'No pudimos hablar con el servidor.', response.status);
  }
  return body as T;
}
