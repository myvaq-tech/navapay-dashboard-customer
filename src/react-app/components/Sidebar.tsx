import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import { Icon, type IconName } from './ui/Icon';
import CircleIconButton from './ui/CircleIconButton';
import { cx } from './ui/cx';
import { getSection } from '../navigation/routes';

interface NavItem {
  label: string;
  icon: IconName;
  path: string;
}

const navigation: NavItem[] = [
  { label: 'الرئيسية', icon: 'home', path: '/' },
  { label: 'نقطة البيع', icon: 'credit_card', path: '/pos' },
  { label: 'المحفظة', icon: 'wallet', path: '/wallet' },
  { label: 'العمليات', icon: 'swap_horiz', path: '/transactions' },
  { label: 'الفواتير', icon: 'description', path: '/invoices' },
  { label: 'التقارير', icon: 'bar_chart', path: '/reports' },
  { label: 'العملاء', icon: 'group', path: '/customers' },
  { label: 'التذكيرات', icon: 'notifications_active', path: '/reminders' },
  { label: 'التصنيفات', icon: 'sell', path: '/categories' },
  { label: 'سجل النشاط', icon: 'history', path: '/activity' },
  { label: 'الإعدادات', icon: 'settings', path: '/settings' },
];

/** Side rail: static on desktop (inline-start side), slide-in drawer below `lg`. */
export default function Sidebar({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const storeName = user?.merchantName || 'NavaPay';
  const isEnterprise = user?.plan === 'enterprise';

  // Enterprise sections (employees, branches, payroll, developers) keep «العملاء» active (B03).
  const section = getSection(location.pathname);
  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path) || section === path;
  };

  return (
    <>
      {/* Scrim for the mobile drawer */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-scrim/32 z-40 lg:hidden animate-fadeIn"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Rail */}
      <aside
        className={cx(
          // Mobile: fixed drawer. Desktop: pinned rail exactly one viewport high (h-dvh), so it never
          // collapses to its content height or scrolls away with long pages.
          'fixed inset-y-0 start-0 z-50 h-dvh w-[260px] lg:sticky lg:top-0 lg:bottom-auto lg:self-start lg:shrink-0',
          'bg-surface-container-lowest border-e border-outline-variant',
          'transition-transform duration-screen ease-in-out motion-reduce:transition-none',
          // Closed drawer slides off the inline-start edge; from lg up the rail is static and never translated.
          !isOpen && 'max-lg:rtl:translate-x-full max-lg:ltr:-translate-x-full',
        )}
      >
        <div className="h-full flex flex-col">
          {/* Header: logo mark is a lime brand moment */}
          {/* Logo row is 64px, the same height as the Header, so their bottom edges line up. */}
          <div className="h-16 shrink-0 px-5 flex items-center justify-between border-b border-outline-variant">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-brand rounded-np-sm flex items-center justify-center">
                <span className="type-title-medium text-on-brand-accent">NP</span>
              </div>
              <h2 className="type-title-large text-on-surface">NavaPay</h2>
            </div>
            <CircleIconButton icon="close" label="إغلاق القائمة" onClick={onClose} className="lg:hidden" />
          </div>
          <div className="px-5 py-3 type-label-large text-on-surface-variant border-b border-outline-variant">{storeName}</div>

          {/* Navigation */}
          <nav aria-label="القائمة الرئيسية" className="flex-1 overflow-y-auto p-3 space-y-1">
            {navigation.map((item) => {
              const active = isActive(item.path);

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={onClose}
                  aria-current={active ? 'page' : undefined}
                  className={cx(
                    'press flex items-center gap-3 min-h-touch px-4 rounded-np-pill type-title-small',
                    active
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-on-surface-variant hover:bg-surface-container',
                  )}
                >
                  <Icon name={item.icon} size={20} filled={active} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Footer: plan tile */}
          <div className="p-3 border-t border-outline-variant">
            <div className="px-4 py-3 bg-surface-container-low rounded-np-md">
              <div className="flex items-center justify-between">
                <span className="type-title-small text-on-surface">
                  {isEnterprise ? 'Enterprise' : 'POS'}
                </span>
                {!isEnterprise && (
                  <button
                    // Upgrade lives in the settings billing tab
                    onClick={() => { navigate('/settings?tab=billing'); onClose(); }}
                    className="type-label-large text-primary underline underline-offset-4"
                  >
                    ترقية
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
