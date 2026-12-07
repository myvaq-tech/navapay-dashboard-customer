import { useTheme } from '../../hooks/useTheme';
import CircleIconButton from './CircleIconButton';

/** Switches between light and dark. The first press leaves "system" mode and persists the choice. */
export default function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, toggle } = useTheme();
  const isDark = resolvedTheme === 'dark';
  return (
    <CircleIconButton
      icon={isDark ? 'light_mode' : 'dark_mode'}
      label={isDark ? 'الوضع الفاتح' : 'الوضع الداكن'}
      onClick={toggle}
      className={className}
    />
  );
}
