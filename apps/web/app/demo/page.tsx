'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { ServerWakeBanner, useServerWake } from '@/components/server-wake';
import { SiteHeader } from '@/components/site-header';
import { api, isWakingError } from '@/lib/api';

type ChatMessage = {
  id: string;
  role: 'customer' | 'assistant' | 'tool';
  content: string;
  createdAt: string;
};

type Conversation = {
  id: string;
  customerName: string;
  businessName: string;
  status: string;
  messages: ChatMessage[];
};

const SUGGESTIONS = [
  '¿Tienen cascos?',
  'Quiero comprar un casco urbano',
  '¿Qué turnos hay para revisión de frenos?',
  'Pasame con una persona',
];

const STORAGE_KEY = 'atiendo.demo.conversation';

export default function DemoPage() {
  const [name, setName] = useState('');
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const waking = useServerWake();
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = window.sessionStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    void api<Conversation>(`public/conversations/${saved}`)
      .then(setConversation)
      .catch(() => window.sessionStorage.removeItem(STORAGE_KEY));
  }, []);

  useEffect(() => {
    if (!conversation) return;
    const timer = window.setInterval(() => {
      void api<Conversation>(`public/conversations/${conversation.id}`)
        .then(setConversation)
        .catch(() => undefined);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [conversation?.id]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation?.messages.length]);

  async function start(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const created = await api<Conversation>('public/businesses/bicicleteria-sur/conversations', {
        method: 'POST',
        body: JSON.stringify({ customerName: name }),
      });
      window.sessionStorage.setItem(STORAGE_KEY, created.id);
      setConversation(created);
    } catch (caught) {
      setError(
        isWakingError(caught)
          ? 'El servidor está despertando. Esperá un minuto y volvé a empezar.'
          : caught instanceof Error
            ? caught.message
            : 'No pude abrir el chat.',
      );
    }
  }

  async function send(content: string) {
    if (!conversation || !content.trim() || sending) return;
    setSending(true);
    setError(null);
    setDraft('');
    try {
      const result = await api<{ conversation: Conversation }>(`public/conversations/${conversation.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
      setConversation(result.conversation);
    } catch (caught) {
      setError(
        isWakingError(caught)
          ? 'El servidor está despertando. Esperá un minuto y volvé a enviar.'
          : caught instanceof Error
            ? caught.message
            : 'No pude enviar el mensaje.',
      );
      setDraft(content);
    } finally {
      setSending(false);
    }
  }

  const waiting =
    conversation?.status === 'open' && conversation.messages.at(-1)?.role === 'customer';

  return (
    <main className="flex min-h-screen flex-col">
      <SiteHeader />
      <ServerWakeBanner waking={waking} />
      <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-6">
        <div className="mb-4">
          <h1 className="serif text-3xl font-medium">Bicicletería Sur</h1>
          <p className="text-sm text-muted">Rosario · taller y venta. Esto es un chat de demostración.</p>
        </div>
        {!conversation ? (
          <form onSubmit={start} className="rounded-3xl border border-line bg-card p-6">
            <label htmlFor="name" className="text-sm font-medium">
              ¿Cómo te llamás?
            </label>
            <input
              id="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-2 w-full rounded-2xl border border-line bg-paper px-4 py-3 outline-none focus:border-moss"
              placeholder="Lucía"
              required
              minLength={2}
            />
            <button type="submit" className="mt-4 rounded-full bg-moss px-5 py-3 text-sm font-medium text-white">
              Empezar
            </button>
            {error ? <p className="mt-3 text-sm text-clay">{error}</p> : null}
          </form>
        ) : (
          <div className="flex min-h-[60vh] flex-1 flex-col rounded-3xl border border-line bg-card">
            <div className="flex items-center justify-between border-b border-line px-4 py-3 text-sm">
              <span>
                Hola, {conversation.customerName}
                {conversation.status === 'handed_off' ? ' · te atiende alguien del local' : ''}
              </span>
              <button
                type="button"
                className="text-muted underline"
                onClick={() => {
                  window.sessionStorage.removeItem(STORAGE_KEY);
                  setConversation(null);
                }}
              >
                Nueva charla
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {conversation.messages.map((message) => (
                <div key={message.id} className={message.role === 'customer' ? 'flex justify-end' : 'flex justify-start'}>
                  <p
                    className={
                      message.role === 'customer'
                        ? 'max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-moss-dark px-3 py-2 text-sm text-white'
                        : 'max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-bl-md bg-paper px-3 py-2 text-sm'
                    }
                  >
                    {message.content}
                  </p>
                </div>
              ))}
              {waiting ? <p className="text-sm text-muted">Atiendo está mirando el catálogo…</p> : null}
              <div ref={bottom} />
            </div>
            <div className="border-t border-line p-3">
              <div className="mb-2 flex flex-wrap gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void send(suggestion)}
                    className="rounded-full border border-line px-3 py-1 text-xs hover:border-moss"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void send(draft);
                }}
              >
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  className="flex-1 rounded-full border border-line bg-paper px-4 py-3 text-sm outline-none focus:border-moss"
                  placeholder="Escribile al local"
                  aria-label="Mensaje"
                />
                <button type="submit" disabled={sending} className="rounded-full bg-ink px-4 py-3 text-sm text-paper">
                  Enviar
                </button>
              </form>
              {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
