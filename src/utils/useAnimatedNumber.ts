import { useEffect, useRef, useState } from 'react';

export function useAnimatedNumber(
  target: number,
  durationMs = 450,
  decimals = 0
): number {
  const [display, setDisplay] = useState<number>(target);
  const currentRef = useRef<number>(target);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    const factor = Math.pow(10, Math.max(0, decimals));
    let rafId = 0;
    const startVal = currentRef.current;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round((startVal + (target - startVal) * eased) * factor) / factor;
      currentRef.current = nextVal;
      setDisplay(nextVal);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, decimals]);

  return display;
}
