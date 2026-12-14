import { useState, type ReactNode } from 'react';
import Dialog from './Dialog';
import Button from '../Button';

export interface ConfirmDialogProps {
  open: boolean;
  /** Called on «إلغاء», scrim, Escape and after the confirm action finishes. */
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** danger = destructive action (DS 9.1 Destructive); primary = reversible action. */
  tone?: 'danger' | 'primary';
  /**
   * The page's existing handler, unchanged. The dialog only shows a loading state while it runs and
   * closes afterwards; the handler keeps its own success / error toasts.
   */
  onConfirm: () => unknown | Promise<unknown>;
  children?: ReactNode;
}

/** Small confirmation dialog shown before an irreversible action (replaces window.confirm). */
export default function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  cancelLabel = 'إلغاء',
  tone = 'danger',
  onConfirm,
  children,
}: ConfirmDialogProps) {
  const [running, setRunning] = useState(false);

  const handleConfirm = async () => {
    setRunning(true);
    try {
      await onConfirm();
    } finally {
      setRunning(false);
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => { if (!running) onClose(); }}
      title={title}
      description={description}
      size="sm"
      hideClose={running}
      dismissible={!running}
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" fullWidth onClick={onClose} disabled={running}>
            {cancelLabel}
          </Button>
          <Button variant={tone} fullWidth onClick={handleConfirm} isLoading={running}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      {children ?? null}
    </Dialog>
  );
}
