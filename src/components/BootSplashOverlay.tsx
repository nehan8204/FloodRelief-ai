import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface BootSplashOverlayProps {
  visible: boolean;
  onComplete: () => void;
}

export function BootSplashOverlay({ visible, onComplete }: BootSplashOverlayProps) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      const quickTimer = window.setTimeout(onComplete, 200);
      return () => window.clearTimeout(quickTimer);
    }

    const start = performance.now();
    const duration = 1100;
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, (elapsed / duration) * 100);
      setProgress(pct);
      if (elapsed < duration) {
        frameId = requestAnimationFrame(tick);
      } else {
        onComplete();
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [visible, onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-[100] bg-[#172638] text-[#FFFFFF] flex flex-col items-center justify-center px-6"
          role="dialog"
          aria-label="FloodRelief AI startup splash"
        >
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-sm text-center space-y-6"
          >
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#00AFA0] text-[#172638] flex items-center justify-center shadow-lg">
              <Shield className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <div className="font-display text-2xl font-extrabold tracking-tight text-[#FFFFFF]">
                FLOODRELIEF AI
              </div>
              <div className="text-xs font-semibold tracking-[0.14em] uppercase text-[#00AFA0]">
                Intelligent Humanitarian Relief Coordination
              </div>
            </div>

            <div className="space-y-2">
              <div className="w-full h-1.5 bg-[#263B50] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#00AFA0] rounded-full"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="text-[11px] font-mono text-[#FFFFFF]/70 tabular-nums">
                Initializing emergency operations console...
              </div>
            </div>

            <button
              type="button"
              onClick={onComplete}
              className="text-xs font-semibold text-[#FFFFFF]/75 hover:text-[#00AFA0] underline underline-offset-4 transition-colors"
            >
              Skip intro
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
