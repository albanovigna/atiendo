'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';

type Product = { stock: number; active: boolean };
type Order = { status: string };
type Appointment = { status: string; startsAt: string };
type Conversation = { status: string };

export default function SummaryPage() {
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    products: Product[];
    orders: Order[];
    appointments: Appointment[];
    conversations: Conversation[];
  } | null>(null);

  useEffect(() => {
    void Promise.all([
      api<Product[]>('owner/products'),
      api<Order[]>('owner/orders'),
      api<Appointment[]>('owner/appointments'),
      api<Conversation[]>('owner/conversations'),
    ])
      .then(([products, orders, appointments, conversations]) =>
        setData({ products, orders, appointments, conversations }),
      )
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
  }, []);

  if (error) return <p className="text-clay">{error}</p>;
  if (!data) return <p className="text-muted">Cargando el local…</p>;

  const cards = [
    ['Conversaciones abiertas', data.conversations.filter((item) => item.status !== 'closed').length, '/panel/conversaciones'],
    ['Pedidos pendientes', data.orders.filter((item) => item.status === 'pending').length, '/panel/pedidos'],
    [
      'Turnos reservados',
      data.appointments.filter((item) => item.status === 'booked' && new Date(item.startsAt) > new Date()).length,
      '/panel/turnos',
    ],
    ['Productos con poco stock', data.products.filter((item) => item.active && item.stock <= 2).length, '/panel/productos'],
  ] as const;

  return (
    <section>
      <h1 className="serif text-4xl font-medium">Bicicletería Sur</h1>
      <p className="mt-1 text-sm text-muted">Lo que el agente hizo, en un solo lugar.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {cards.map(([label, value, href]) => (
          <Link key={label} href={href} className="rounded-3xl border border-line bg-card p-5">
            <p className="text-sm text-muted">{label}</p>
            <p className="serif mt-2 text-4xl">{value}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
