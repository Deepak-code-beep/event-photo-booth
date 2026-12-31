import { useEffect, useRef, useState } from 'react';

/**
 * Counts down from `from` to 0 once `running` is true, then calls `onComplete`.
 * Returns the current value; 0 means "finished".
 */
export function useCountdown(from: number, running: boolean, onComplete: () => void): number {
  const [value, setValue] = useState(from);
  const callbackRef = useRef(onComplete);
  callbackRef.current = onComplete;

  useEffect(() => {
    if (!running) {
      setValue(from);
      return;
    }

    setValue(from);
    let current = from;
    const timer = window.setInterval(() => {
      current -= 1;
      setValue(current);
      if (current <= 0) {
        window.clearInterval(timer);
        callbackRef.current();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [from, running]);

  return value;
}
