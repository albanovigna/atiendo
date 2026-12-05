'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { formatPesos, formatWhen, orderStatusLabel } from '@/lib/format';

type Order = {
  id: string;
  customerName: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  totalAmount: number;
  createdAt: string;
  items: { productName: string; quantity: number }[];
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    return api<Order[]>('owner/orders').then(setOrders);
  }

  useEffect(() => {
    void load().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
  }, []);

  async function changeStatus(id: string, status: Order['status']) {
    setError(null);
    try {
      await api(`owner/orders/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pude actualizar el pedido.');
    }
  }

  if (!orders && !error) return <p className="text-muted">Cargando pedidos…</p>;

  return (
    <section>
      <h1 className="serif text-4xl font-medium">Pedidos</h1>
      {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
      {orders && orders.length === 0 ? <p className="mt-4 text-sm text-muted">No hay pedidos todavía.</p> : null}
      <div className="mt-4 overflow-x-auto rounded-3xl border border-line bg-card">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Cuándo</th>
              <th className="px-4 py-3 font-medium">Cliente</th>
              <th className="px-4 py-3 font-medium">Ítems</th>
              <th className="px-4 py-3 font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {orders?.map((order) => (
              <tr key={order.id} className="border-t border-line">
                <td className="px-4 py-3">{formatWhen(order.createdAt)}</td>
                <td className="px-4 py-3">{order.customerName}</td>
                <td className="px-4 py-3">{order.items.map((item) => `${item.quantity} × ${item.productName}`).join(', ')}</td>
                <td className="px-4 py-3">{formatPesos(order.totalAmount)}</td>
                <td className="px-4 py-3">
                  <label className="sr-only" htmlFor={`status-${order.id}`}>
                    Estado de {order.customerName}
                  </label>
                  <select
                    id={`status-${order.id}`}
                    value={order.status}
                    onChange={(event) => void changeStatus(order.id, event.target.value as Order['status'])}
                    className="rounded-full border border-line bg-paper px-2 py-1"
                  >
                    {Object.entries(orderStatusLabel).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
