import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import { notificationsService, Notification } from '../services';
import { Icon } from './ui/Icon';
import CircleIconButton from './ui/CircleIconButton';
import ThemeToggle from './ui/ThemeToggle';
import Avatar from './ui/Avatar';
import { CountBadge } from './ui/Badge';
import { cx } from './ui/cx';

/** Status dot color for a notification type (meaning-bearing colors only). */
function notificationDotClass(type: string): string {
  switch (type) {
    case 'payment':
    case 'transaction':
      return 'bg-success';
    case 'invoice':
      return 'bg-info';
    case 'refund':
      return 'bg-pending';
    case 'security':
      return 'bg-error-status';
    case 'marketing':
      return 'bg-on-surface-variant';
    default:
      return 'bg-outline';
  }
}

const MENU_ITEM =
  'press flex w-full items-center gap-3 min-h-touch px-3 rounded-np-md text-start type-title-small text-on-surface hover:bg-surface-container';

export default function Header({ onMenuClick }: { onMenuClick: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const [notifResponse, statsResponse] = await Promise.all([
          notificationsService.list({ limit: 5 }),
          notificationsService.getStats()
        ]);
        setNotifications(notifResponse.data || []);
        setUnreadCount(statsResponse.unread);
      } catch (error) {
        console.error('Failed to fetch notifications:', error);
      }
    };

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, []);

  const recentNotifications = notifications;

  // Mark the clicked notification as read (POST /notifications/:id/read) then open the notifications page
  const handleNotificationClick = async (notification: Notification) => {
    setShowNotifications(false);
    if (!notification.read) {
      try {
        await notificationsService.markAsRead(notification.id);
        setNotifications(prev => prev.map(n => n.id === notification.id ? { ...n, read: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
      } catch (error) {
        console.error('Failed to mark notification as read:', error);
      }
    }
    navigate('/notifications');
  };

  const topLevelPaths = new Set([
    '/', '/pos', '/wallet', '/invoices', '/transactions', '/reports',
    '/customers', '/reminders', '/categories', '/activity', '/settings',
    '/notifications', '/employees', '/branches', '/payroll', '/developers',
  ]);
  const showBackButton = !topLevelPaths.has(location.pathname);

  const handleBack = () => {
    const parts = location.pathname.split('/').filter(Boolean);
    if (parts.length <= 1) {
      navigate('/');
    } else {
      navigate('/' + parts.slice(0, -1).join('/'));
    }
  };

  const displayName = user?.name || 'المستخدم';

  return (
    // Transparent top bar: same tone as the canvas so scrolling content does not show through.
    <header className="bg-background sticky top-0 z-30">
      <div className="px-[var(--np-space-screen-x)] py-2.5 flex items-center justify-between">
        {/* Start section */}
        <div className="flex items-center gap-2">
          {showBackButton && (
            <button
              onClick={handleBack}
              className="press flex items-center gap-2 min-h-btn-sm px-3 rounded-np-pill text-on-surface hover:bg-surface-container type-title-small"
            >
              <Icon name="arrow_back" />
              <span className="hidden sm:inline">رجوع</span>
            </button>
          )}
          <CircleIconButton icon="menu" label="القائمة" onClick={onMenuClick} className="lg:hidden" />
        </div>

        {/* End section */}
        <div className="flex items-center gap-2">
          <ThemeToggle />

          {/* Notifications */}
          <div className="relative">
            <CircleIconButton
              icon="notifications"
              label="الإشعارات"
              dot={unreadCount > 0}
              onClick={() => setShowNotifications(!showNotifications)}
            />

            {/* Notifications Dropdown */}
            {showNotifications && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowNotifications(false)}
                />
                <div className="absolute end-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-surface-container-lowest border border-outline-variant rounded-np-md z-50 animate-scaleIn overflow-hidden">
                  <div className="p-4 border-b border-outline-variant flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="type-title-medium text-on-surface">الإشعارات</h3>
                      {unreadCount > 0 && <CountBadge count={unreadCount} />}
                    </div>
                    <Link
                      to="/notifications"
                      onClick={() => setShowNotifications(false)}
                      className="type-label-large text-primary underline underline-offset-4"
                    >
                      عرض الكل
                    </Link>
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {recentNotifications.length === 0 ? (
                      <div className="p-8 text-center type-body-medium text-on-surface-variant">
                        لا توجد إشعارات
                      </div>
                    ) : (
                      recentNotifications.map((notification) => (
                        <div
                          key={notification.id}
                          onClick={() => handleNotificationClick(notification)}
                          className={cx(
                            'p-4 border-b border-outline-variant last:border-b-0 hover:bg-surface-container cursor-pointer',
                            !notification.read && 'bg-surface-container-low',
                          )}
                        >
                          <div className="flex gap-3">
                            <div
                              className={cx(
                                'w-2 h-2 rounded-full mt-2 flex-shrink-0',
                                notificationDotClass(notification.type),
                              )}
                            />
                            <div className="flex-1">
                              <p className="type-title-small text-on-surface">{notification.title}</p>
                              <p className="type-body-medium text-on-surface-variant mt-1">{notification.message}</p>
                              <p className="type-body-small text-on-surface-variant mt-1">
                                <bdi>
                                  {new Date(notification.createdAt).toLocaleDateString('ar-SY-u-nu-latn', {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </bdi>
                              </p>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* User Menu */}
          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              aria-label={displayName}
              className="press flex items-center gap-3 p-1.5 pe-3 rounded-np-pill hover:bg-surface-container"
            >
              <Avatar name={displayName} />
              <div className="hidden md:block text-start">
                <div className="type-title-small text-on-surface">{displayName}</div>
                <div className="type-body-small text-on-surface-variant">{user?.merchantName || 'NavaPay'}</div>
              </div>
              <Icon name="keyboard_arrow_down" size={20} className="text-on-surface-variant" />
            </button>

            {/* User Dropdown */}
            {showUserMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowUserMenu(false)}
                />
                <div className="absolute end-0 mt-2 w-64 bg-surface-container-lowest border border-outline-variant rounded-np-md z-50 animate-scaleIn overflow-hidden">
                  <div className="p-4 border-b border-outline-variant">
                    <div className="flex items-center gap-3">
                      <Avatar name={displayName} size={56} />
                      <div className="flex-1 min-w-0">
                        <div className="type-title-medium text-on-surface truncate">{displayName}</div>
                        <div className="type-body-medium text-on-surface-variant truncate">
                          <bdi>{user?.phone || ''}</bdi>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 px-3 py-1.5 bg-surface-container-low rounded-np-xs type-label-medium text-on-surface-variant">
                      {user?.merchantName || 'NavaPay'}
                    </div>
                  </div>

                  <div className="p-2">
                    <Link to="/settings?tab=profile" onClick={() => setShowUserMenu(false)} className={MENU_ITEM}>
                      <Icon name="person" size={20} />
                      <span>الملف الشخصي</span>
                    </Link>
                    <Link to="/settings" onClick={() => setShowUserMenu(false)} className={MENU_ITEM}>
                      <Icon name="settings" size={20} />
                      <span>الإعدادات</span>
                    </Link>
                  </div>

                  <div className="p-2 border-t border-outline-variant">
                    <button
                      onClick={async () => {
                        setShowUserMenu(false);
                        await logout();
                        navigate('/login');
                      }}
                      className={cx(MENU_ITEM, 'text-error hover:bg-error-container')}
                    >
                      <Icon name="logout" size={20} />
                      <span>تسجيل الخروج</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
