import { useState, useEffect, useCallback } from 'react';
import EmptyState from '@/react-app/components/EmptyState';
import ConfirmDialog from '@/react-app/components/ui/ConfirmDialog';

import { SkeletonList } from '@/react-app/components/LoadingSpinner';
import { useToast } from '@/react-app/contexts/ToastContext';
import { notificationsService, Notification, getErrorMessage } from '../services';
import { Icon } from '@/react-app/components/ui/Icon';

export default function Notifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  // Deleting cannot be undone: confirm first
  const [notificationToDelete, setNotificationToDelete] = useState<Notification | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // Backend pagination total (may exceed the loaded page)
  const [totalCount, setTotalCount] = useState(0);
  const { showToast } = useToast();

  const fetchNotifications = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await notificationsService.list({ limit: 100 });
      setNotifications(response.data || []);
      setTotalCount(response.total ?? (response.data || []).length);
      // The service returns success: false instead of throwing when the request fails
      if (!response.success) {
        showToast('error', 'فشل في تحميل الإشعارات');
      }
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
      showToast('error', getErrorMessage(error, 'فشل في تحميل الإشعارات'));
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const unreadCount = notifications.filter(n => !n.read).length;
  const filteredNotifications = filter === 'unread'
    ? notifications.filter(n => !n.read)
    : notifications;

  const markAsRead = async (id: string) => {
    try {
      await notificationsService.markAsRead(id);
      setNotifications(prev =>
        prev.map(n => n.id === id ? { ...n, read: true } : n)
      );
    } catch (error) {
      console.error('Failed to mark as read:', error);
      showToast('error', getErrorMessage(error, 'فشل في تحديد الإشعار كمقروء'));
    }
  };

  const markAllAsRead = async () => {
    try {
      await notificationsService.markAllAsRead();
      setNotifications(prev =>
        prev.map(n => ({ ...n, read: true }))
      );
    } catch (error) {
      console.error('Failed to mark all as read:', error);
      showToast('error', getErrorMessage(error, 'فشل في تحديد الكل كمقروء'));
    }
  };

  const deleteNotification = async (id: string) => {
    try {
      await notificationsService.delete(id);
      setNotifications(prev => prev.filter(n => n.id !== id));
      setTotalCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Failed to delete notification:', error);
      showToast('error', getErrorMessage(error, 'فشل في حذف الإشعار'));
    }
  };

  const getNotificationIcon = (type: Notification['type']) => {
    switch (type) {
      case 'payment':
        return <Icon name="attach_money" size={20} className="text-success" />;
      case 'invoice':
        return <Icon name="description" size={20} className="text-pending" />;
      case 'refund':
        return <Icon name="refresh" size={20} className="text-error" />;
      case 'system':
        return <Icon name="error" size={20} className="text-primary" />;
      // Backend NotificationType values
      case 'transaction':
        return <Icon name="attach_money" size={20} className="text-success" />;
      case 'security':
        return <Icon name="gpp_maybe" size={20} className="text-error" />;
      case 'marketing':
        return <Icon name="campaign" size={20} className="text-on-surface-variant" />;
      default:
        return <Icon name="notifications" size={20} className="text-primary" />;
    }
  };

  const getNotificationBg = (type: Notification['type']) => {
    switch (type) {
      case 'payment':
        return 'bg-success-container';
      case 'invoice':
        return 'bg-pending-container';
      case 'refund':
        return 'bg-error-container';
      case 'system':
        return 'bg-surface-container';
      // Backend NotificationType values
      case 'transaction':
        return 'bg-success-container';
      case 'security':
        return 'bg-error-container';
      case 'marketing':
        return 'bg-surface-container';
      default:
        return 'bg-surface-container';
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'الآن';
    if (diffMins < 60) return `منذ ${diffMins} دقيقة`;
    if (diffHours < 24) return `منذ ${diffHours} ساعة`;
    if (diffDays === 1) return 'أمس';
    if (diffDays < 7) return `منذ ${diffDays} أيام`;

    return date.toLocaleDateString('ar-SY-u-nu-latn', {
      day: 'numeric',
      month: 'short'
    });
  };

  return (
    <>
      <div className="max-w-4xl mx-auto animate-fadeIn">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-ink-surface rounded-full flex items-center justify-center">
                <Icon name="notifications" size={24} className="text-on-ink-surface" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-on-surface">الإشعارات</h1>
                {unreadCount > 0 && (
                  <p className="text-on-surface-variant">لديك {unreadCount} إشعار غير مقروء</p>
                )}
              </div>
            </div>

            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="flex items-center gap-2 px-4 py-2 text-primary hover:bg-on-surface/8 rounded-full transition-colors font-medium"
              >
                <Icon name="done_all" size={18} />
                <span>تحديد الكل كمقروء</span>
              </button>
            )}
          </div>

          {/* Filter Tabs */}
          <div className="flex gap-2 bg-surface-container p-1 rounded-np-md inline-flex">
            <button
              onClick={() => setFilter('all')}
              className={`px-6 py-2 rounded-full font-medium transition-all ${
                filter === 'all'
                  ? 'bg-surface-container-lowest text-on-surface '
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              الكل ({Math.max(totalCount, notifications.length)})
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={`px-6 py-2 rounded-full font-medium transition-all ${
                filter === 'unread'
                  ? 'bg-surface-container-lowest text-on-surface '
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              غير مقروءة ({unreadCount})
            </button>
          </div>
        </div>

        {/* Notifications List */}
        {isLoading ? (
          <SkeletonList items={5} />
        ) : filteredNotifications.length === 0 ? (
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
            <EmptyState
              icon="notifications"
              title={filter === 'unread' ? 'لا توجد إشعارات غير مقروءة' : 'لا توجد إشعارات'}
              description={filter === 'unread' ? 'رائع! لقد قرأت جميع إشعاراتك' : 'ستظهر الإشعارات الجديدة هنا'}
            />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotifications.map((notification) => (
              <div
                key={notification.id}
                className={`rounded-np-md border border-outline-variant bg-surface-container-lowest p-5 transition-all group ${
                  notification.read
                    ? ''
                    : 'border-outline-variant '
                }`}
              >
                <div className="flex gap-4">
                  {/* Icon */}
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${getNotificationBg(notification.type)}`}>
                    {getNotificationIcon(notification.type)}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4 mb-1">
                      <h3 className={`font-bold ${notification.read ? 'text-on-surface' : 'text-on-surface'}`}>
                        {notification.title}
                      </h3>
                      <span className="text-sm text-on-surface-variant whitespace-nowrap">
                        {formatTime(notification.createdAt)}
                      </span>
                    </div>
                    <p className={`text-sm mb-3 ${notification.read ? 'text-on-surface-variant' : 'text-on-surface'}`}>
                      {notification.message}
                    </p>

                    {/* Actions */}
                    <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      {!notification.read && (
                        <button
                          onClick={() => markAsRead(notification.id)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-primary hover:bg-on-surface/8 rounded-full transition-colors"
                        >
                          <Icon name="check" size={14} />
                          <span>تحديد كمقروء</span>
                        </button>
                      )}
                      <button
                        onClick={() => setNotificationToDelete(notification)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-error hover:bg-error-container rounded-full transition-colors"
                      >
                        <Icon name="delete" size={14} />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>

                  {/* Unread Indicator */}
                  {!notification.read && (
                    <div className="w-2 h-2 bg-primary rounded-full flex-shrink-0 mt-2" />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={!!notificationToDelete}
        onClose={() => setNotificationToDelete(null)}
        title="حذف الإشعار"
        description={<>سيُحذف الإشعار «<bdi>{notificationToDelete?.title}</bdi>» نهائياً.</>}
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => notificationToDelete && deleteNotification(notificationToDelete.id)}
      />
    </>
  );
}
