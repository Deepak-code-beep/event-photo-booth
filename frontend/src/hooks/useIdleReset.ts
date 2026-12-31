import { useEffect, useRef } from 'react';

/**
 * Returns the booth to the welcome screen when a guest walks away mid-flow.
 * Disabled when `enabled` is false (home screen, admin panel, active print).
 */
export function useIdleReset(enabled: boolean, seconds: number, onIdle: () => void): void {
  const callbackRef = useRef(onIdle);
  callbackRef.current = onIdle;

  useEffect(() => {
    if (!enabled || seconds <= 0) return;

    let timer = window.setTimeout(() => callbackRef.current(), seconds * 1000);

    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => callbackRef.current(), seconds * 1000);
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach((event) => window.addEventListener(event, reset, { passive: true }));

    return () => {
      window.clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, reset));
    };
  }, [enabled, seconds]);
}
