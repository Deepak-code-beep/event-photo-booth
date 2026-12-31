import { useCallback, useEffect, useState } from 'react';
import { FALLBACK_CONFIG, fetchConfig } from '../lib/api';
import type { BoothConfig } from '../types';

interface BoothConfigState {
  config: BoothConfig;
  serviceOnline: boolean;
  checking: boolean;
  refresh: () => void;
}

/**
 * Loads booth settings from the local service. The UI still renders (never a
 * blank screen) if the service is down — it shows an offline warning instead.
 */
export function useBoothConfig(): BoothConfigState {
  const [config, setConfig] = useState<BoothConfig>(FALLBACK_CONFIG);
  const [serviceOnline, setServiceOnline] = useState(false);
  const [checking, setChecking] = useState(true);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    let cancelled = false;
    setChecking(true);

    fetchConfig()
      .then((loaded) => {
        if (cancelled) return;
        setConfig(loaded);
        setServiceOnline(true);
      })
      .catch(() => {
        if (cancelled) return;
        setServiceOnline(false);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tick]);

  // Keep checking in the background so the booth recovers on its own when the
  // service is restarted during an event.
  useEffect(() => {
    if (serviceOnline) return;
    const timer = window.setInterval(() => setTick((value) => value + 1), 10000);
    return () => window.clearInterval(timer);
  }, [serviceOnline]);

  return { config, serviceOnline, checking, refresh };
}
