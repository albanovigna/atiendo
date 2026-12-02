import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 60;

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:3001';
const OWNER_KEY = process.env.OWNER_API_KEY;
const LOCAL_OWNER_KEY = 'demo-owner-key';

function ownerKey(): string | null {
  if (OWNER_KEY && OWNER_KEY.length >= 8) return OWNER_KEY;
  if (process.env.NODE_ENV === 'production') return null;
  return LOCAL_OWNER_KEY;
}

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  const { path } = await context.params;
  const url = `${API_URL.replace(/\/$/, '')}/${path.join('/')}${request.nextUrl.search}`;
  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  if (path[0] === 'owner' || path[0] === 'mcp') {
    const key = ownerKey();
    if (!key) {
      return NextResponse.json({ error: 'Falta OWNER_API_KEY en el servidor.' }, { status: 500 });
    }
    headers.set('x-owner-key', key);
  }

  try {
    const response = await fetch(url, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.text(),
      cache: 'no-store',
      signal: AbortSignal.timeout(55_000),
    });
    const text = await response.text();
    return new NextResponse(text, {
      status: response.status,
      headers: { 'content-type': response.headers.get('content-type') ?? 'application/json' },
    });
  } catch {
    return NextResponse.json(
      { error: 'El servidor está despertando. Esperá un minuto y probá de nuevo.', waking: true },
      { status: 503 },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
