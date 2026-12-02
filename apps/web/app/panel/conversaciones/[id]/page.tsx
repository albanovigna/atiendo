'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import { conversationStatusLabel, toolLabel } from '@/lib/format';

type Message = {
  id: string;
  role: 'customer' | 'assistant' | 'tool';
  content: string;
  internal: boolean;
  toolName: string | null;
};

type Conversation = {
  id: string;
  customerName: string;
  status: string;
  messages: Message[];
};

export default function ConversationDetailPage() {
  const params = useParams<{ id: string }>();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const data = await api<Conversation>(`owner/conversations/${params.id}`);
    setConversation(data);
  }

  useEffect(() => {
    void load().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
    const timer = window.setInterval(() => {
      void load().catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [params.id]);

  async function reply(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    setError(null);
    try {
      const data = await api<Conversation>(`owner/conversations/${params.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: draft }),
      });
      setConversation(data);
      setDraft('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pude responder.');
    }
  }

  if (error && !conversation) return <p className="text-clay">{error}</p>;
  if (!conversation) return <p className="text-muted">Cargando…</p>;

  return (
    <section>
      <Link href="/panel/conversaciones" className="text-sm text-muted">
        ← Conversaciones
      </Link>
      <div className="mt-2 flex items-end justify-between gap-3">
        <h1 className="serif text-4xl font-medium">{conversation.customerName}</h1>
        <span className="text-sm text-moss">{conversationStatusLabel[conversation.status] ?? conversation.status}</span>
      </div>
      <div className="mt-4 space-y-3 rounded-3xl border border-line bg-card p-4">
        {conversation.messages.map((message) => {
          if (message.role === 'tool') {
            return (
              <p key={message.id} className="text-xs text-muted">
                {toolLabel[message.toolName ?? ''] ?? message.toolName}
              </p>
            );
          }
          if (message.internal) return null;
          return (
            <div key={message.id} className={message.role === 'customer' ? 'flex justify-end' : 'flex justify-start'}>
              <p
                className={
                  message.role === 'customer'
                    ? 'max-w-[80%] whitespace-pre-wrap rounded-2xl bg-moss-dark px-3 py-2 text-sm text-white'
                    : 'max-w-[80%] whitespace-pre-wrap rounded-2xl bg-paper px-3 py-2 text-sm'
                }
              >
                {message.content}
              </p>
            </div>
          );
        })}
      </div>
      <form onSubmit={reply} className="mt-3 flex gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="flex-1 rounded-full border border-line bg-card px-4 py-3 text-sm outline-none focus:border-moss"
          placeholder="Responder como el local"
          aria-label="Respuesta del local"
        />
        <button type="submit" className="rounded-full bg-ink px-4 py-3 text-sm text-paper">
          Enviar
        </button>
      </form>
      {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
    </section>
  );
}
