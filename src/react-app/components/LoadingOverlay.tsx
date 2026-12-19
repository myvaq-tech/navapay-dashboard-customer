import LoadingSpinner from './LoadingSpinner';

interface LoadingOverlayProps {
  message?: string;
}

export default function LoadingOverlay({ message = 'جاري التحميل...' }: LoadingOverlayProps) {
  return (
    <div className="fixed inset-0 bg-scrim/32 flex items-center justify-center z-50 animate-fadeIn">
      <div className="bg-surface-container-lowest border border-outline-variant rounded-np-lg p-8 flex flex-col items-center gap-4 min-w-[200px]">
        <LoadingSpinner size="lg" />
        <p className="type-title-medium text-on-surface">{message}</p>
      </div>
    </div>
  );
}
