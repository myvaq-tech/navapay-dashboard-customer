import { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { Icon, type IconName } from '../components/ui/Icon';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface Toast {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

interface ToastContextType {
  showToast: (type: ToastType, message: string, duration?: number) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Stable identity: pages that use showToast in useCallback/useEffect deps must not re-run on every toast change
  const showToast = useCallback((type: ToastType, message: string, duration = 3000) => {
    const id = Math.random().toString(36).substr(2, 9);
    const newToast: Toast = { id, type, message, duration };

    setToasts(prev => [...prev, newToast]);

    if (duration > 0) {
      setTimeout(() => {
        setToasts(prev => prev.filter(toast => toast.id !== id));
      }, duration);
    }
  }, []);

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(toast => toast.id !== id));
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed top-4 inset-x-4 z-[100] flex flex-col items-center gap-2 pointer-events-none">
        {toasts.map(toast => (
          <ToastNotification
            key={toast.id}
            toast={toast}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return context;
}

function ToastNotification({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  // Status families have a fixed meaning in every theme (design-system 2.3).
  const config: Record<ToastType, { icon: IconName; classes: string }> = {
    success: { icon: 'check_circle', classes: 'bg-success-container text-on-success-container' },
    error: { icon: 'cancel', classes: 'bg-error-status-container text-on-error-status-container' },
    warning: { icon: 'warning', classes: 'bg-pending-container text-on-pending-container' },
    info: { icon: 'info', classes: 'bg-info-container text-on-info-container' },
  };

  const { icon, classes } = config[toast.type];

  return (
    <div className="animate-slideDown pointer-events-auto w-full max-w-md">
      <div
        role="status"
        className={`${classes} border border-outline-variant rounded-np-md ps-4 pe-2 py-3 flex items-center gap-3 min-h-touch`}
      >
        <Icon name={icon} className="flex-shrink-0" />
        <p className="flex-1 type-title-small">{toast.message}</p>
        <button
          onClick={onClose}
          aria-label="إغلاق"
          className="press flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full hover:bg-on-surface/10"
        >
          <Icon name="close" size={20} />
        </button>
      </div>
    </div>
  );
}
