'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ServerWakeBanner, useServerWake } from '@/components/server-wake';
import { SiteHeader } from '@/components/site-header';

const links = [
  ['/panel', 'Resumen'],
  ['/panel/conversaciones', 'Conversaciones'],
  ['/panel/pedidos', 'Pedidos'],
  ['/panel/turnos', 'Turnos'],
  ['/panel/productos', 'Productos'],
];

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const waking = useServerWake();
  return (
    <div className="min-h-screen">
      <SiteHeader panel />
      <ServerWakeBanner waking={waking} />
      <div className="mx-auto grid max-w-6xl gap-6 px-4 pb-12 md:grid-cols-[200px_1fr] md:px-8">
        <nav className="flex gap-2 overflow-x-auto md:flex-col">
          {links.map(([href, label]) => {
            const active = href === '/panel' ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={
                  active
                    ? 'rounded-full bg-ink px-3 py-2 text-sm text-paper md:rounded-2xl'
                    : 'rounded-full px-3 py-2 text-sm text-muted hover:bg-card md:rounded-2xl'
                }
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <div>{children}</div>
      </div>
    </div>
  );
}
