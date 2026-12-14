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
    // Inline pill (no longer fixed): placed by the page, so it never covers header controls or content.
    <button
      onClick={handleClick}
      className={cx(
        'press inline-flex items-center gap-2 min-h-btn-sm px-4 rounded-np-pill',
        'bg-surface-container-lowest border border-outline-variant text-on-surface type-title-small',
        className,
      )}
    >
      <Icon name="arrow_back" />
      <span>{label}</span>
    </button>
  );
}
