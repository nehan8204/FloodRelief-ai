import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export type ToastVariant = 'success' | 'warning' | 'error' | 'info';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  variant: ToastVariant;
}

interface ToastBannerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; iconColor: string; Icon: typeof CheckCircle2 }
> = {
  success: {
    container: 'bg-[#FFFFFF] border-[#239B75]/45 text-[#172638]',
    iconColor: 'text-[#239B75]',
    Icon: CheckCircle2,
  },
  warning: {
    container: 'bg-[#FFFFFF] border-[#FF9B45]/55 text-[#172638]',
    iconColor: 'text-[#C86414]',
    Icon: AlertTriangle,
  },
  error: {
    container: 'bg-[#FFFFFF] border-[#E65353]/55 text-[#172638]',
    iconColor: 'text-[#E65353]',
    Icon: XCircle,
  },
  info: {
    container: 'bg-[#FFFFFF] border-[#00AFA0]/45 text-[#172638]',
    iconColor: 'text-[#00AFA0]',
    Icon: Info,
  },
};

export function ToastBanner({ toasts, onDismiss }: ToastBannerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-[90] flex flex-col gap-2.5 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      role="region"
      aria-label="System notifications"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const cfg = VARIANT_STYLES[toast.variant];
          const Icon = cfg.Icon;
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={`pointer-events-auto rounded-xl border shadow-lg px-4 py-3 flex items-start gap-3 ${cfg.container}`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${cfg.iconColor}`} />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-[#172638] leading-snug">{toast.title}</div>
                {toast.message && (
                  <p className="text-[11px] text-[#263B50]/85 mt-0.5 leading-relaxed">
                    {toast.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                className="p-1 rounded-md text-[#263B50]/60 hover:text-[#172638] hover:bg-[#F3F6F9] transition-colors shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
