'use client';

import { useEffect, useState } from 'react';
import { api, isWakingError } from '@/lib/api';

export function useServerWake(): boolean {
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const slow = window.setTimeout(() => {
      if (!cancelled) setWaking(true);
    }, 1200);

    const probe = async () => {
      try {
        await api('health');
        if (!cancelled) setWaking(false);
        return true;
      } catch (error) {
        if (!cancelled && (isWakingError(error) || error instanceof TypeError)) setWaking(true);
        return false;
      }
    };

    void (async () => {
      const ready = await probe();
      window.clearTimeout(slow);
      if (ready || cancelled) return;
      setWaking(true);
      for (let attempt = 0; attempt < 12 && !cancelled; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 4000));
        if (await probe()) return;
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(slow);
    };
  }, []);

  return waking;
}

export function ServerWakeBanner({ waking }: { waking: boolean }) {
  if (!waking) return null;
  return (
    <p role="status" className="border-b border-line bg-clay/10 px-5 py-3 text-sm text-ink md:px-8">
      Estamos despertando el servidor. El plan gratis se duerme cuando nadie lo usa; puede tardar hasta un minuto.
    </p>
  );
}
