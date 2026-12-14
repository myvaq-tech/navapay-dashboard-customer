import { useNavigate } from 'react-router';
import EmptyState from '../components/EmptyState';

/** Catch-all for unknown routes inside the dashboard layout (was a blank page). */
export default function NotFound() {
  const navigate = useNavigate();

  return (
    <EmptyState
      icon="search"
      title="الصفحة غير موجودة"
      description="الرابط الذي فتحته غير صحيح أو لم يعد متاحاً."
      actionLabel="العودة للرئيسية"
      onAction={() => navigate('/')}
    />
  );
}
