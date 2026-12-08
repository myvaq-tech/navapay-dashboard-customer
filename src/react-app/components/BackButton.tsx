import { useNavigate } from 'react-router';
import { Icon } from './ui/Icon';
import { cx } from './ui/cx';

interface BackButtonProps {
  to?: string;
  label?: string;
  className?: string;
}

export default function BackButton({ to = '/', label = 'الرئيسية', className = '' }: BackButtonProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    if (to) {
      navigate(to);
    } else {
      navigate(-1);
    }
  };

  return (
    // Same on-screen corner as before (physical left = end side in RTL), expressed logically.
    <button
      onClick={handleClick}
      className={cx(
        'press fixed top-4 end-4 z-50 flex items-center gap-2 min-h-btn-sm px-4 rounded-np-pill',
        'bg-surface-container-lowest border border-outline-variant text-on-surface type-title-small',
        className,
      )}
    >
      <Icon name="arrow_back" />
      <span>{label}</span>
    </button>
  );
}
