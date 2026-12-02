'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { appointmentStatusLabel, formatWhen } from '@/lib/format';

type Appointment = {
  id: string;
  customerName: string;
  serviceName: string;
  startsAt: string;
  status: 'booked' | 'cancelled';
};

export default function AppointmentsPage() {
  const [rows, setRows] = useState<Appointment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    return api<Appointment[]>('owner/appointments').then(setRows);
  }

  useEffect(() => {
    void load().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
  }, []);

  async function cancel(id: string) {
    setError(null);
    try {
      await api(`owner/appointments/${id}`, { method: 'PATCH' });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pude cancelar el turno.');
    }
  }

  if (!rows && !error) return <p className="text-muted">Cargando turnos…</p>;

  return (
    <section>
      <h1 className="serif text-4xl font-medium">Turnos</h1>
      {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
      {rows && rows.length === 0 ? <p className="mt-4 text-sm text-muted">No hay turnos reservados.</p> : null}
      <ul className="mt-4 space-y-3">
        {rows?.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-card px-4 py-3">
            <div>
              <p className="font-medium">{row.serviceName}</p>
              <p className="text-sm text-muted">
                {row.customerName} · {formatWhen(row.startsAt)} · {appointmentStatusLabel[row.status]}
              </p>
            </div>
            {row.status === 'booked' ? (
              <button type="button" onClick={() => void cancel(row.id)} className="rounded-full border border-line px-3 py-1.5 text-sm">
                Cancelar
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
