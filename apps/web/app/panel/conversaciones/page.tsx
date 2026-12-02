'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { conversationStatusLabel, formatWhen } from '@/lib/format';

type Row = {
  id: string;
  customerName: string;
  status: string;
  updatedAt: string;
  lastMessage: string | null;
};

export default function ConversationsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api<Row[]>('owner/conversations')
      .then(setRows)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
  }, []);

  if (error) return <p className="text-clay">{error}</p>;
  if (!rows) return <p className="text-muted">Cargando conversaciones…</p>;

  return (
    <section>
      <h1 className="serif text-4xl font-medium">Conversaciones</h1>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Todavía nadie escribió. La demo está en /demo.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={`/panel/conversaciones/${row.id}`} className="block px-4 py-3 hover:bg-paper">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium">{row.customerName}</p>
                  <span className="text-xs text-muted">{formatWhen(row.updatedAt)}</span>
                </div>
                <p className="mt-1 line-clamp-1 text-sm text-muted">{row.lastMessage ?? 'Sin mensajes'}</p>
                <p className="mt-1 text-xs text-moss">{conversationStatusLabel[row.status] ?? row.status}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
