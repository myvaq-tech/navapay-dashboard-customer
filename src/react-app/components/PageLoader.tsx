export default function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="flex flex-col items-center gap-3" role="status">
        <div className="w-10 h-10 rounded-full border-4 border-outline-variant border-t-on-surface animate-spin" />
        <span className="type-body-medium text-on-surface-variant">جاري التحميل...</span>
      </div>
    </div>
  );
}
