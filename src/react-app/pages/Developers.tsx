import { useState, useEffect } from 'react';
import ConfirmDialog from '@/react-app/components/ui/ConfirmDialog';
import { useSearchParams } from 'react-router';
import SectionTabs from '@/react-app/components/SectionTabs';
import { getCustomerSectionTabs } from '@/react-app/navigation/sectionTabs';
import { useAuth } from '../contexts/AuthContext';

import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { developersService, ApiKey, Webhook as WebhookType, ApiLog, CreateApiKeyDto, CreateWebhookDto, getErrorMessage, API_BASE_URL } from '../services';
import { WEBHOOK_EVENT_TYPES } from '../services/developers.service';
import { useToast } from '../contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';
import Dialog from '@/react-app/components/ui/Dialog';

interface DevelopersErrors {
  keys?: string;
  webhooks?: string;
  logs?: string;
}

const DEV_TABS = ['keys', 'webhooks', 'logs', 'docs'] as const;
type DevTab = (typeof DEV_TABS)[number];

export default function Developers() {
  const { showToast } = useToast();
  const { isEnterprise } = useAuth();
  // Tab mirrored in the URL (?tab=) so it can be linked; client-only, never sent to the server
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const activeTab: DevTab = (DEV_TABS as readonly string[]).includes(requestedTab ?? '') ? (requestedTab as DevTab) : 'keys';
  const setActiveTab = (tab: DevTab) => setSearchParams({ tab }, { replace: true });
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookType[]>([]);
  const [apiLogs, setApiLogs] = useState<ApiLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Per-tab load failures (backend message, e.g. a 403 plan error) and the retry trigger
  const [loadErrors, setLoadErrors] = useState<DevelopersErrors>({});
  const [reloadKey, setReloadKey] = useState(0);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isCreateWebhookModalOpen, setIsCreateWebhookModalOpen] = useState(false);
  // Revoking a key / deleting a webhook cannot be undone: confirm first
  const [keyToRevoke, setKeyToRevoke] = useState<ApiKey | null>(null);
  const [webhookToDelete, setWebhookToDelete] = useState<WebhookType | null>(null);
  // Id of the webhook whose PATCH /merchant/webhooks/:id/toggle is in flight
  const [togglingWebhookId, setTogglingWebhookId] = useState<string | null>(null);
  const [visibleKeys, setVisibleKeys] = useState<Set<string>>(new Set());
  const [visibleSecrets, setVisibleSecrets] = useState<Set<string>>(new Set());
  const [_selectedLog, _setSelectedLog] = useState<ApiLog | null>(null);
  // One-time secret keys returned by POST /merchant/api-keys (key id -> secret); never returned again by the API
  const [newSecrets, setNewSecrets] = useState<Record<string, string>>({});
  // Number of API requests today (pagination total of GET /merchant/api-logs?from=<today>&to=<now>)
  const [todayRequestsCount, setTodayRequestsCount] = useState<number | null>(null);

  // Absolute API base URL shown in the docs tab
  const docsBaseUrl = (/^https?:\/\//.test(API_BASE_URL) ? API_BASE_URL : window.location.origin + API_BASE_URL).replace(/\/$/, '');

  // Load data
  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      // Each tab fails on its own (e.g. a 403 plan message on one endpoint must not hide the others)
      const [keysResult, webhooksResult, logsResult, todayResult] = await Promise.allSettled([
        developersService.listApiKeys(),
        developersService.listWebhooks(),
        developersService.getApiLogs(),
        developersService.getApiLogs({ from: startOfToday.toISOString(), to: new Date().toISOString(), limit: 1 })
      ]);
      const errors: DevelopersErrors = {};

      if (keysResult.status === 'fulfilled') {
        setApiKeys(keysResult.value);
      } else {
        console.error('Failed to load API keys:', keysResult.reason);
        setApiKeys([]);
        errors.keys = getErrorMessage(keysResult.reason, 'فشل في تحميل مفاتيح API');
      }
      if (webhooksResult.status === 'fulfilled') {
        setWebhooks(webhooksResult.value);
      } else {
        console.error('Failed to load webhooks:', webhooksResult.reason);
        setWebhooks([]);
        errors.webhooks = getErrorMessage(webhooksResult.reason, 'فشل في تحميل الـ Webhooks');
      }
      if (logsResult.status === 'fulfilled') {
        setApiLogs(logsResult.value.data ?? []);
      } else {
        console.error('Failed to load API logs:', logsResult.reason);
        setApiLogs([]);
        errors.logs = getErrorMessage(logsResult.reason, 'فشل في تحميل سجل الطلبات');
      }
      if (todayResult.status === 'fulfilled') {
        setTodayRequestsCount(todayResult.value.total);
      } else {
        console.error('Failed to load today requests count:', todayResult.reason);
        setTodayRequestsCount(null);
      }
      setLoadErrors(errors);
      setIsLoading(false);
    };

    loadData();
  }, [reloadKey]);

  // Create API Key
  const handleCreateApiKey = async (data: CreateApiKeyDto) => {
    try {
      const newKey = await developersService.createApiKey(data);
      const { secretKey, ...keyData } = newKey;
      // The create response has no isActive: a just-created key is active
      setApiKeys([{ ...keyData, isActive: keyData.isActive ?? true, permissions: keyData.permissions ?? [] }, ...apiKeys]);
      if (secretKey) {
        setNewSecrets(prev => ({ ...prev, [newKey.id]: secretKey }));
        setVisibleKeys(prev => new Set(prev).add(newKey.id));
      }
      setIsCreateModalOpen(false);
      showToast('success', 'تم إنشاء المفتاح. انسخه الآن، لن يظهر مرة أخرى', 8000);
    } catch (error) {
      console.error('Failed to create API key:', error);
      showToast('error', getErrorMessage(error, 'فشل في إنشاء مفتاح API'), 6000);
    }
  };

  // Revoke API Key
  const handleRevokeApiKey = async (id: string) => {
    try {
      await developersService.revokeApiKey(id);
      // The backend soft-revokes (isActive=false): keep the key in the list, shown as disabled
      setApiKeys(apiKeys.map(k => (k.id === id ? { ...k, isActive: false } : k)));
      showToast('success', 'تم إلغاء المفتاح');
    } catch (error) {
      console.error('Failed to revoke API key:', error);
      showToast('error', getErrorMessage(error, 'فشل في إلغاء المفتاح'), 6000);
    }
  };

  // Create Webhook
  const handleCreateWebhook = async (data: CreateWebhookDto) => {
    try {
      const newWebhook = await developersService.createWebhook(data);
      setWebhooks([newWebhook, ...webhooks]);
      setIsCreateWebhookModalOpen(false);
      // Tell the user which unsupported events were not sent to the backend
      const droppedEvents = developersService.getUnsupportedWebhookEvents(data.events);
      if (droppedEvents.length > 0) {
        showToast('warning', `تم إنشاء الـ Webhook بدون الأحداث غير المدعومة: ${droppedEvents.join('، ')}`, 6000);
      }
    } catch (error) {
      console.error('Failed to create webhook:', error);
      showToast('error', getErrorMessage(error, 'فشل في إنشاء الـ Webhook'), 6000);
    }
  };

  // Delete Webhook
  const handleDeleteWebhook = async (id: string) => {
    try {
      await developersService.deleteWebhook(id);
      setWebhooks(webhooks.filter(w => w.id !== id));
    } catch (error) {
      console.error('Failed to delete webhook:', error);
      showToast('error', getErrorMessage(error, 'فشل في حذف الـ Webhook'), 6000);
    }
  };

  // Enable / disable Webhook (PATCH /merchant/webhooks/:id/toggle with { isActive })
  const handleToggleWebhook = async (webhook: WebhookType) => {
    if (togglingWebhookId) return;
    const nextActive = !webhook.isActive;
    setTogglingWebhookId(webhook.id);
    try {
      const updated = await developersService.toggleWebhook(webhook.id, nextActive);
      const isActive = typeof updated.isActive === 'boolean' ? updated.isActive : nextActive;
      setWebhooks(prev => prev.map(w => (w.id === webhook.id ? { ...w, isActive } : w)));
      showToast('success', isActive ? 'تم تفعيل الـ Webhook' : 'تم تعطيل الـ Webhook');
    } catch (error) {
      console.error('Failed to toggle webhook:', error);
      showToast('error', getErrorMessage(error, nextActive ? 'فشل في تفعيل الـ Webhook' : 'فشل في تعطيل الـ Webhook'), 6000);
    } finally {
      setTogglingWebhookId(null);
    }
  };

  const toggleKeyVisibility = (keyId: string) => {
    setVisibleKeys(prev => {
      const next = new Set(prev);
      if (next.has(keyId)) {
        next.delete(keyId);
      } else {
        next.add(keyId);
      }
      return next;
    });
  };

  const toggleSecretVisibility = (webhookId: string) => {
    setVisibleSecrets(prev => {
      const next = new Set(prev);
      if (next.has(webhookId)) {
        next.delete(webhookId);
      } else {
        next.add(webhookId);
      }
      return next;
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    showToast('success', 'تم النسخ');
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('ar-SY-u-nu-latn', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getStatusColor = (status: number) => {
    if (status >= 200 && status < 300) return 'text-success';
    if (status >= 400 && status < 500) return 'text-pending';
    return 'text-error';
  };

  /* Reserved for future webhook delivery status display
  const getDeliveryStatusColor = (status: 'success' | 'failed' | 'pending') => {
    if (status === 'success') return 'bg-success-container text-success';
    if (status === 'failed') return 'bg-error-container text-error';
    return 'bg-pending-container text-pending';
  }; */

  return (
    <>
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-14 h-14 bg-ink-surface rounded-full flex items-center justify-center">
              <Icon name="code" size={28} className="text-on-ink-surface" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-on-surface">المطورين</h1>
              <p className="text-on-surface-variant">إدارة مفاتيح API ومراقبة الطلبات والأحداث</p>
            </div>
          </div>

          <SectionTabs tabs={getCustomerSectionTabs(isEnterprise)} label="أقسام العملاء" className="mb-6" />

          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="key" size={20} className="text-primary" />
                <p className="text-sm text-on-surface">مفاتيح API</p>
              </div>
              <p className="text-3xl font-bold text-primary font-numbers">
                {loadErrors.keys ? '—' : apiKeys.filter(k => k.isActive).length}
              </p>
              <p className="text-xs text-on-surface-variant mt-1">نشط من أصل {loadErrors.keys ? '—' : apiKeys.length}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="webhook" size={20} className="text-success" />
                <p className="text-sm text-on-surface">Webhooks</p>
              </div>
              <p className="text-3xl font-bold text-success font-numbers">
                {loadErrors.webhooks ? '—' : webhooks.filter(w => w.isActive).length}
              </p>
              <p className="text-xs text-on-surface-variant mt-1">نشط من أصل {loadErrors.webhooks ? '—' : webhooks.length}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-success/20">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="show_chart" size={20} className="text-success" />
                <p className="text-sm text-on-surface">الطلبات اليوم</p>
              </div>
              <p className="text-3xl font-bold text-success font-numbers">{todayRequestsCount ?? '—'}</p>
              <p className="text-xs text-on-surface-variant mt-1">
                {loadErrors.logs
                  ? '—'
                  : apiLogs.length > 0
                  ? `معدل النجاح ${Math.round((apiLogs.filter(l => l.statusCode >= 200 && l.statusCode < 300).length / apiLogs.length) * 100)}%`
                  : '-'}
              </p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-pending/30">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="schedule" size={20} className="text-pending" />
                <p className="text-sm text-on-surface">متوسط الاستجابة</p>
              </div>
              <p className="text-3xl font-bold text-pending font-numbers">
                {loadErrors.logs
                  ? '—'
                  : apiLogs.length > 0
                  ? Math.round(apiLogs.reduce((sum, l) => sum + l.responseTimeMs, 0) / apiLogs.length)
                  : '-'}
              </p>
              <p className="text-xs text-on-surface-variant mt-1">ميلي ثانية</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mb-6">
          <div className="flex border-b border-outline-variant overflow-x-auto">
            <button
              onClick={() => setActiveTab('keys')}
              className={`flex-1 px-6 py-4 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'keys'
                  ? 'text-primary border-b-2 border-primary bg-surface-container'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Icon name="key" size={20} />
                <span>مفاتيح API</span>
              </div>
            </button>
            <button
              onClick={() => setActiveTab('webhooks')}
              className={`flex-1 px-6 py-4 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'webhooks'
                  ? 'text-primary border-b-2 border-primary bg-surface-container'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Icon name="webhook" size={20} />
                <span>Webhooks</span>
              </div>
            </button>
            <button
              onClick={() => setActiveTab('logs')}
              className={`flex-1 px-6 py-4 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'logs'
                  ? 'text-primary border-b-2 border-primary bg-surface-container'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Icon name="show_chart" size={20} />
                <span>سجل الطلبات</span>
              </div>
            </button>
            <button
              onClick={() => setActiveTab('docs')}
              className={`flex-1 px-6 py-4 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'docs'
                  ? 'text-primary border-b-2 border-primary bg-surface-container'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Icon name="book" size={20} />
                <span>التوثيق</span>
              </div>
            </button>
          </div>

          <div className="p-6">
            {activeTab === 'keys' && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-xl font-bold text-on-surface">مفاتيح API</h2>
                    <p className="text-sm text-on-surface-variant">إدارة مفاتيح الوصول إلى API</p>
                  </div>
                  <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setIsCreateModalOpen(true)}>
                    إنشاء مفتاح جديد
                  </Button>
                </div>

                {isLoading ? (
                  <SkeletonTable rows={5} />
                ) : loadErrors.keys ? (
                  <EmptyState
                    icon="error"
                    title="تعذّر تحميل مفاتيح API"
                    description={loadErrors.keys}
                    actionLabel="إعادة المحاولة"
                    onAction={() => setReloadKey((k) => k + 1)}
                  />
                ) : apiKeys.length === 0 ? (
                  <div className="text-center py-16">
                    <Icon name="key" size={64} className="mx-auto text-outline mb-4" />
                    <h3 className="text-xl font-bold text-on-surface mb-2">لا توجد مفاتيح API</h3>
                    <p className="text-on-surface-variant mb-6">قم بإنشاء مفتاح API للبدء</p>
                    <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setIsCreateModalOpen(true)}>
                      إنشاء مفتاح جديد
                    </Button>
                  </div>
                ) : (
                <div className="space-y-4">
                  {apiKeys.map((key) => (
                    <div
                      key={key.id}
                      className={`border-2 rounded-np-md p-6 transition-all ${
                        key.isActive
                          ? 'border-success/30 bg-success-container'
                          : 'border-outline-variant bg-surface-container-low'
                      }`}
                    >
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-lg font-bold text-on-surface">{key.name}</h3>
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-np-xs text-xs font-medium ${
                              key.isActive
                                ? 'bg-success-container text-success'
                                : 'bg-surface-container-high text-on-surface'
                            }`}>
                              {key.isActive ? (
                                <>
                                  <Icon name="check_circle" size={12} />
                                  نشط
                                </>
                              ) : (
                                <>
                                  <Icon name="block" size={12} />
                                  معطل
                                </>
                              )}
                            </span>
                          </div>
                          <p className="text-sm text-on-surface-variant mb-3">
                            تم الإنشاء في {formatDateTime(key.createdAt)}
                          </p>

                          <div className="flex items-center gap-3 mb-4">
                            <div
                              className={`flex-1 bg-surface-container rounded-np-md px-4 py-3 font-mono text-sm break-all ${newSecrets[key.id] ? 'cursor-pointer' : ''}`}
                              onClick={newSecrets[key.id] ? () => copyToClipboard(newSecrets[key.id]) : undefined}
                              title={newSecrets[key.id] ? 'انقر للنسخ - لن يظهر المفتاح مرة أخرى' : undefined}
                            >
                              {/* The full secret is known only right after creation (one-time) */}
                              {visibleKeys.has(key.id)
                                ? newSecrets[key.id] || `****${key.lastFour}`
                                : `••••••••••••${key.lastFour}`}
                            </div>
                            <button
                              onClick={() => toggleKeyVisibility(key.id)}
                              className="p-2 hover:bg-surface-container-low rounded-full transition-colors"
                              title={visibleKeys.has(key.id) ? 'إخفاء' : 'عرض'}
                            >
                              {visibleKeys.has(key.id) ? <Icon name="visibility_off" size={20} /> : <Icon name="visibility" size={20} />}
                            </button>
                          </div>

                          <div className="grid grid-cols-3 gap-4">
                            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-3">
                              <p className="text-xs text-on-surface-variant mb-1">الصلاحيات</p>
                              <p className="text-sm font-medium text-on-surface">
                                {key.permissions.length > 0 ? key.permissions.join(', ') : 'كل الصلاحيات'}
                              </p>
                            </div>
                            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-3">
                              <p className="text-xs text-on-surface-variant mb-1">آخر استخدام</p>
                              <p className="text-sm font-medium text-on-surface">
                                {key.lastUsedAt ? formatDateTime(key.lastUsedAt).split(',')[0] : 'لم يستخدم'}
                              </p>
                            </div>
                            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-3">
                              <p className="text-xs text-on-surface-variant mb-1">تاريخ الانتهاء</p>
                              <p className="text-sm font-medium text-on-surface">
                                {key.expiresAt ? formatDateTime(key.expiresAt).split(',')[0] : 'لا ينتهي'}
                              </p>
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => setKeyToRevoke(key)}
                          className="p-2 hover:bg-error-container text-error rounded-full transition-colors"
                          title="إلغاء"
                        >
                          <Icon name="delete" size={20} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                )}
              </div>
            )}

            {activeTab === 'webhooks' && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-xl font-bold text-on-surface">Webhooks</h2>
                    <p className="text-sm text-on-surface-variant">استقبال إشعارات الأحداث في تطبيقك</p>
                  </div>
                  <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setIsCreateWebhookModalOpen(true)}>
                    إنشاء Webhook
                  </Button>
                </div>

                {isLoading ? (
                  <SkeletonTable rows={5} />
                ) : loadErrors.webhooks ? (
                  <EmptyState
                    icon="error"
                    title="تعذّر تحميل الـ Webhooks"
                    description={loadErrors.webhooks}
                    actionLabel="إعادة المحاولة"
                    onAction={() => setReloadKey((k) => k + 1)}
                  />
                ) : webhooks.length === 0 ? (
                  <div className="text-center py-16">
                    <Icon name="webhook" size={64} className="mx-auto text-outline mb-4" />
                    <h3 className="text-xl font-bold text-on-surface mb-2">لا توجد Webhooks</h3>
                    <p className="text-on-surface-variant mb-6">قم بإنشاء Webhook لاستقبال الإشعارات</p>
                    <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setIsCreateWebhookModalOpen(true)}>
                      إنشاء Webhook
                    </Button>
                  </div>
                ) : (
                <>
                {/* Webhooks List */}
                <div className="space-y-4 mb-8">
                  {webhooks.map((webhook) => (
                    <div
                      key={webhook.id}
                      className={`border-2 rounded-np-md p-6 transition-all ${
                        webhook.isActive
                          ? 'border-success/30 bg-success-container'
                          : 'border-outline-variant bg-surface-container-low'
                      }`}
                    >
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-lg font-bold text-on-surface">{webhook.name}</h3>
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-np-xs text-xs font-medium ${
                              webhook.isActive
                                ? 'bg-success-container text-success'
                                : 'bg-surface-container-high text-on-surface'
                            }`}>
                              {webhook.isActive ? (
                                <>
                                  <Icon name="check_circle" size={12} />
                                  نشط
                                </>
                              ) : (
                                <>
                                  <Icon name="block" size={12} />
                                  معطل
                                </>
                              )}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 mb-3">
                            <div className="flex-1 bg-surface-container rounded-np-md px-4 py-3 font-mono text-sm break-all">
                              {webhook.url}
                            </div>
                            <button
                              onClick={() => copyToClipboard(webhook.url)}
                              className="p-2 hover:bg-surface-container-low rounded-full transition-colors flex-shrink-0"
                              title="نسخ"
                            >
                              <Icon name="content_copy" size={20} />
                            </button>
                          </div>

                          <div className="flex items-center gap-3 mb-4">
                            <p className="text-xs text-on-surface-variant">Signing Secret:</p>
                            <div className="flex-1 bg-surface-container rounded-np-md px-4 py-2 font-mono text-xs">
                              {visibleSecrets.has(webhook.id)
                                ? webhook.secret
                                : webhook.secret.slice(0, 15) + '•••••••••••'}
                            </div>
                            <button
                              onClick={() => toggleSecretVisibility(webhook.id)}
                              className="p-2 hover:bg-surface-container-low rounded-full transition-colors"
                              title={visibleSecrets.has(webhook.id) ? 'إخفاء' : 'عرض'}
                            >
                              {visibleSecrets.has(webhook.id) ? <Icon name="visibility_off" size={18} /> : <Icon name="visibility" size={18} />}
                            </button>
                            <button
                              onClick={() => copyToClipboard(webhook.secret)}
                              className="p-2 hover:bg-surface-container-low rounded-full transition-colors"
                              title="نسخ"
                            >
                              <Icon name="content_copy" size={18} />
                            </button>
                          </div>

                          <div className="mb-4">
                            <p className="text-xs text-on-surface-variant mb-2">الأحداث المفعلة:</p>
                            <div className="flex flex-wrap gap-2">
                              {webhook.events.map((event) => (
                                <span
                                  key={event}
                                  className="inline-flex items-center px-3 py-1 bg-surface-container text-primary rounded-np-xs text-xs font-mono"
                                >
                                  {event}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-4">
                            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-3">
                              <p className="text-xs text-on-surface-variant mb-1">التسليمات الناجحة</p>
                              <p className="text-lg font-bold text-success font-numbers">
                                {webhook.successCount.toLocaleString('ar-SY-u-nu-latn')}
                              </p>
                            </div>
                            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-3">
                              <p className="text-xs text-on-surface-variant mb-1">التسليمات الفاشلة</p>
                              <p className="text-lg font-bold text-error font-numbers">
                                {webhook.failureCount.toLocaleString('ar-SY-u-nu-latn')}
                              </p>
                            </div>
                            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-3">
                              <p className="text-xs text-on-surface-variant mb-1">آخر تفعيل</p>
                              <p className="text-sm font-medium text-on-surface">
                                {webhook.lastTriggeredAt ? formatDateTime(webhook.lastTriggeredAt).split(',')[0] : 'لم يفعل'}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2">
                          <Button
                            variant="outline"
                            onClick={() => handleToggleWebhook(webhook)}
                            isLoading={togglingWebhookId === webhook.id}
                            disabled={togglingWebhookId === webhook.id}
                          >
                            {webhook.isActive ? 'تعطيل' : 'تفعيل'}
                          </Button>
                          <button
                            onClick={() => setWebhookToDelete(webhook)}
                            className="p-2 hover:bg-error-container text-error rounded-full transition-colors"
                            title="حذف"
                          >
                            <Icon name="delete" size={20} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                </>
                )}
              </div>
            )}

            {activeTab === 'logs' && (
              <div>
                <div className="mb-6">
                  <h2 className="text-xl font-bold text-on-surface">سجل الطلبات</h2>
                  <p className="text-sm text-on-surface-variant">مراقبة استخدام API في الوقت الفعلي</p>
                </div>

                {isLoading ? (
                  <SkeletonTable rows={8} />
                ) : loadErrors.logs ? (
                  <EmptyState
                    icon="error"
                    title="تعذّر تحميل سجل الطلبات"
                    description={loadErrors.logs}
                    actionLabel="إعادة المحاولة"
                    onAction={() => setReloadKey((k) => k + 1)}
                  />
                ) : apiLogs.length === 0 ? (
                  <div className="text-center py-16">
                    <Icon name="show_chart" size={64} className="mx-auto text-outline mb-4" />
                    <h3 className="text-xl font-bold text-on-surface mb-2">لا توجد طلبات</h3>
                    <p className="text-on-surface-variant">لم يتم تسجيل أي طلبات API بعد</p>
                  </div>
                ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="border-b border-outline-variant">
                      <tr>
                        <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الوقت</th>
                        <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الطريقة</th>
                        <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">نقطة النهاية</th>
                        <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الحالة</th>
                        <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">زمن الاستجابة</th>
                        <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {apiLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-surface-container-low transition-colors">
                            <td className="px-6 py-4">
                              <span className="text-sm text-on-surface font-numbers">
                                {formatDateTime(log.createdAt)}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-np-xs text-xs font-medium font-mono ${
                                log.method === 'GET' ? 'bg-surface-container text-primary' :
                                log.method === 'POST' ? 'bg-success-container text-success' :
                                log.method === 'PUT' || log.method === 'PATCH' ? 'bg-success-container text-success' :
                                'bg-error-container text-error'
                              }`}>
                                {log.method}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <span className="text-sm text-on-surface font-mono">{log.endpoint}</span>
                            </td>
                            <td className="px-6 py-4">
                              <span className={`font-bold font-mono ${getStatusColor(log.statusCode)}`}>
                                {log.statusCode}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <span className="text-sm text-on-surface font-numbers">
                                {log.responseTimeMs} ms
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <span className="text-sm text-on-surface-variant truncate max-w-[150px] inline-block font-mono">
                                {log.ipAddress || '-'}
                              </span>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                )}
              </div>
            )}

            {activeTab === 'docs' && (
              <div className="prose max-w-none">
                <h2 className="text-2xl font-bold text-on-surface mb-4">توثيق NavaPay API</h2>
                <p className="text-on-surface mb-6">
                  استخدم NavaPay API لدمج نظام الدفع في تطبيقاتك وخدماتك.
                </p>

                <div className="bg-surface-container-low rounded-np-md p-6 border border-outline-variant mb-6">
                  <h3 className="text-lg font-bold text-on-surface mb-3">نقطة النهاية الأساسية</h3>
                  <code className="block bg-ink-surface text-on-ink-surface p-4 rounded-np-md font-mono text-sm">
                    {docsBaseUrl}
                  </code>
                </div>

                <div className="space-y-6">
                  <div>
                    <h3 className="text-xl font-bold text-on-surface mb-3">المصادقة</h3>
                    <p className="text-on-surface mb-3">
                      استخدم مفتاح API في رأس X-API-Key:
                    </p>
                    <div className="bg-ink-surface text-on-ink-surface p-4 rounded-np-md font-mono text-sm overflow-x-auto">
                      <div className="text-on-ink-surface-variant">// cURL</div>
                      <div className="text-on-ink-surface">curl -X POST \</div>
                      <div className="text-on-ink-surface ms-4">{docsBaseUrl}/gateway/checkout \</div>
                      <div className="text-on-ink-surface ms-4">-H "X-API-Key: YOUR_API_KEY"</div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-on-surface mb-3">Webhooks</h3>
                    <p className="text-on-surface mb-3">
                      استقبل إشعارات فورية عند حدوث أحداث معينة في حسابك. يتم إرسال POST request إلى URL المسجل مع توقيع HMAC للتحقق.
                    </p>
                    <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant mb-3">
                      <p className="text-sm font-bold text-on-surface mb-2">الأحداث المتاحة:</p>
                      <ul className="space-y-1 text-sm text-on-surface">
                        <li><code className="bg-surface-container-high px-2 py-0.5 rounded-np-xs text-xs">payment.completed</code> - اكتملت عملية الدفع</li>
                        <li><code className="bg-surface-container-high px-2 py-0.5 rounded-np-xs text-xs">payment.failed</code> - فشلت عملية الدفع</li>
                        <li><code className="bg-surface-container-high px-2 py-0.5 rounded-np-xs text-xs">invoice.created</code> - تم إنشاء فاتورة جديدة</li>
                        <li><code className="bg-surface-container-high px-2 py-0.5 rounded-np-xs text-xs">invoice.paid</code> - تم دفع الفاتورة</li>
                        <li><code className="bg-surface-container-high px-2 py-0.5 rounded-np-xs text-xs">invoice.overdue</code> - تأخرت الفاتورة</li>
                        <li><code className="bg-surface-container-high px-2 py-0.5 rounded-np-xs text-xs">refund.completed</code> - اكتمل الاسترجاع</li>
                      </ul>
                    </div>
                    <div className="bg-ink-surface text-on-ink-surface p-4 rounded-np-md font-mono text-sm overflow-x-auto">
                      <div className="text-on-ink-surface-variant">// التحقق من التوقيع (Node.js)</div>
                      <div className="text-on-ink-surface">const crypto = require('crypto');</div>
                      <div className="text-on-ink-surface">const signature = req.headers['x-navapay-signature'];</div>
                      <div className="text-on-ink-surface">const hash = crypto</div>
                      <div className="text-on-ink-surface ms-4">.createHmac('sha256', WEBHOOK_SECRET)</div>
                      <div className="text-on-ink-surface ms-4">.update(JSON.stringify(req.body))</div>
                      <div className="text-on-ink-surface ms-4">.digest('hex');</div>
                      <div className="text-on-ink-surface">if (hash === signature) {'{'} /* verified */ {'}'}</div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-on-surface mb-3">إنشاء دفعة</h3>
                    <div className="bg-ink-surface text-on-ink-surface p-4 rounded-np-md font-mono text-sm overflow-x-auto mb-3">
                      <div className="text-on-ink-surface-variant">// POST /api/v1/gateway/checkout</div>
                      <div className="text-on-ink-surface">{'{'}</div>
                      <div className="text-on-ink-surface ms-4">"amount": "250000.00",</div>
                      <div className="text-on-ink-surface ms-4">"currency": "SYP",</div>
                      <div className="text-on-ink-surface ms-4">"reference": "ORDER-1001",</div>
                      <div className="text-on-ink-surface ms-4">"description": "عملية شراء"</div>
                      <div className="text-on-ink-surface">{'}'}</div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-on-surface mb-3">رموز الحالة</h3>
                    <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-center gap-3">
                          <span className="font-mono text-success font-bold">200</span>
                          <span className="text-on-surface">نجح الطلب</span>
                        </li>
                        <li className="flex items-center gap-3">
                          <span className="font-mono text-success font-bold">201</span>
                          <span className="text-on-surface">تم الإنشاء بنجاح</span>
                        </li>
                        <li className="flex items-center gap-3">
                          <span className="font-mono text-pending font-bold">400</span>
                          <span className="text-on-surface">طلب غير صالح</span>
                        </li>
                        <li className="flex items-center gap-3">
                          <span className="font-mono text-pending font-bold">401</span>
                          <span className="text-on-surface">غير مصرح</span>
                        </li>
                        <li className="flex items-center gap-3">
                          <span className="font-mono text-error font-bold">500</span>
                          <span className="text-on-surface">خطأ في الخادم</span>
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
      {isCreateModalOpen && (
        <CreateAPIKeyModal
          onClose={() => setIsCreateModalOpen(false)}
          onCreate={handleCreateApiKey}
        />
      )}

      <ConfirmDialog
        open={!!keyToRevoke}
        onClose={() => setKeyToRevoke(null)}
        title="إلغاء مفتاح API"
        description={<>سيتوقف المفتاح <bdi>{keyToRevoke?.name}</bdi> عن العمل فوراً في أي تكامل يستخدمه. لا يمكن التراجع عن هذا الإجراء.</>}
        confirmLabel="إلغاء المفتاح"
        cancelLabel="تراجع"
        onConfirm={() => keyToRevoke && handleRevokeApiKey(keyToRevoke.id)}
      />
      <ConfirmDialog
        open={!!webhookToDelete}
        onClose={() => setWebhookToDelete(null)}
        title="حذف الـ Webhook"
        description={<>لن تصل الإشعارات إلى <bdi dir="ltr">{webhookToDelete?.url}</bdi> بعد الحذف. لا يمكن التراجع عن هذا الإجراء.</>}
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => webhookToDelete && handleDeleteWebhook(webhookToDelete.id)}
      />

      {isCreateWebhookModalOpen && (
        <CreateWebhookModal
          onClose={() => setIsCreateWebhookModalOpen(false)}
          onCreate={handleCreateWebhook}
        />
      )}
    </>
  );
}

function CreateAPIKeyModal({ onClose, onCreate }: { onClose: () => void; onCreate: (data: CreateApiKeyDto) => void }) {
  const [keyName, setKeyName] = useState('');
  // Same values as the read / write toggles below (the backend accepts any permission strings; default '*' when omitted)
  const [permissions, setPermissions] = useState<string[]>(['read']);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!keyName.trim()) return;
    setIsSubmitting(true);
    try {
      await onCreate({
        name: keyName,
        permissions: permissions.length > 0 ? permissions : undefined
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const togglePermission = (permission: string) => {
    setPermissions(prev =>
      prev.includes(permission)
        ? prev.filter(p => p !== permission)
        : [...prev, permission]
    );
  };

  return (
    <Dialog open onClose={onClose} title="إنشاء مفتاح API جديد" description="قم بإنشاء مفتاح API للوصول إلى خدمات NavaPay" size="md" dismissible={false} footer={<>          <Button variant="outline" onClick={onClose} fullWidth>
            إلغاء
          </Button>
          <Button fullWidth disabled={!keyName.trim() || isSubmitting} onClick={handleSubmit}>
            {isSubmitting ? 'جاري الإنشاء...' : 'إنشاء المفتاح'}
          </Button>
        </>}>
        <div className="space-y-6 mb-6">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              اسم المفتاح
            </label>
            <input
              type="text"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="مثال: Production API Key"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-3">
              الصلاحيات
            </label>
            <div className="space-y-3">
              <button
                onClick={() => togglePermission('read')}
                className={`w-full p-4 rounded-np-md border-2 text-start transition-all ${
                  permissions.includes('read')
                    ? 'border-primary bg-surface-container'
                    : 'border-outline-variant hover:border-outline-variant'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-5 h-5 rounded-np-xs border-2 flex items-center justify-center flex-shrink-0 mt-0.5 ${
                    permissions.includes('read')
                      ? 'border-primary bg-primary'
                      : 'border-outline'
                  }`}>
                    {permissions.includes('read') && (
                      <Icon name="check_circle" size={14} className="text-on-primary" />
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="font-bold text-on-surface mb-1">قراءة (Read)</p>
                    <p className="text-sm text-on-surface-variant">الوصول لقراءة البيانات فقط</p>
                  </div>
                </div>
              </button>

              <button
                onClick={() => togglePermission('write')}
                className={`w-full p-4 rounded-np-md border-2 text-start transition-all ${
                  permissions.includes('write')
                    ? 'border-primary bg-surface-container'
                    : 'border-outline-variant hover:border-outline-variant'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-5 h-5 rounded-np-xs border-2 flex items-center justify-center flex-shrink-0 mt-0.5 ${
                    permissions.includes('write')
                      ? 'border-primary bg-primary'
                      : 'border-outline'
                  }`}>
                    {permissions.includes('write') && (
                      <Icon name="check_circle" size={14} className="text-on-primary" />
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="font-bold text-on-surface mb-1">كتابة (Write)</p>
                    <p className="text-sm text-on-surface-variant">إنشاء وتعديل البيانات</p>
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="bg-pending-container border border-pending/30 rounded-np-md p-4">
            <div className="flex gap-3">
              <Icon name="error" size={20} className="text-pending flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-on-surface mb-1">تنبيه أمان</p>
                <p className="text-sm text-on-surface">
                  احتفظ بمفتاح API في مكان آمن. لن تتمكن من رؤيته مرة أخرى بعد إنشائه.
                </p>
              </div>
            </div>
          </div>
        </div>
    </Dialog>
  );
}

function CreateWebhookModal({ onClose, onCreate }: { onClose: () => void; onCreate: (data: CreateWebhookDto) => void }) {
  const [webhookName, setWebhookName] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const { showToast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Only backend-supported events (WebhookEventType)
  const availableEvents: readonly string[] = WEBHOOK_EVENT_TYPES;

  const toggleEvent = (event: string) => {
    setSelectedEvents(prev =>
      prev.includes(event)
        ? prev.filter(e => e !== event)
        : [...prev, event]
    );
  };

  const handleSubmit = async () => {
    if (!webhookName.trim() || !webhookUrl.trim() || selectedEvents.length === 0) return;
    // Backend validates the URL (IsUrl); require a full https URL without spaces
    const isValidHttpsUrl = (() => {
      try {
        const url = new URL(webhookUrl);
        return url.protocol === 'https:' && url.hostname.includes('.') && !/\s/.test(webhookUrl);
      } catch {
        return false;
      }
    })();
    if (!isValidHttpsUrl) {
      showToast('error', 'عنوان الـ Webhook يجب أن يكون رابط https صالحاً');
      return;
    }
    setIsSubmitting(true);
    try {
      await onCreate({
        name: webhookName,
        url: webhookUrl,
        events: selectedEvents
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title="إنشاء Webhook جديد" description="استقبل إشعارات الأحداث في تطبيقك" size="lg" dismissible={false} footer={<>          <Button variant="outline" onClick={onClose} fullWidth>
            إلغاء
          </Button>
          <Button fullWidth disabled={!webhookName.trim() || !webhookUrl.trim() || selectedEvents.length === 0 || isSubmitting} onClick={handleSubmit}>
            {isSubmitting ? 'جاري الإنشاء...' : 'إنشاء Webhook'}
          </Button>
        </>}>
        <div className="space-y-6 mb-6">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              اسم Webhook
            </label>
            <input
              type="text"
              value={webhookName}
              onChange={(e) => setWebhookName(e.target.value)}
              placeholder="مثال: Production Webhook"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              URL نقطة النهاية
            </label>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://example.com/api/webhooks/navapay"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 font-mono"
            />
            <p className="text-xs text-on-surface-variant mt-2">
              سيتم إرسال POST requests إلى هذا العنوان عند حدوث الأحداث المختارة
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-3">
              الأحداث المطلوبة
            </label>
            <div className="grid grid-cols-2 gap-3">
              {availableEvents.map((event) => (
                <button
                  key={event}
                  onClick={() => toggleEvent(event)}
                  className={`p-4 rounded-np-md border-2 text-start transition-all ${
                    selectedEvents.includes(event)
                      ? 'border-primary bg-surface-container'
                      : 'border-outline-variant hover:border-outline-variant'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-5 h-5 rounded-np-xs border-2 flex items-center justify-center flex-shrink-0 mt-0.5 ${
                      selectedEvents.includes(event)
                        ? 'border-primary bg-primary'
                        : 'border-outline'
                    }`}>
                      {selectedEvents.includes(event) && (
                        <Icon name="check_circle" size={14} className="text-on-primary" />
                      )}
                    </div>
                    <div className="flex-1">
                      <p className="font-mono text-sm text-on-surface">{event}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-surface-container border border-outline-variant rounded-np-md p-4">
            <div className="flex gap-3">
              <Icon name="info" size={20} className="text-primary flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-on-surface mb-1">معلومة</p>
                <p className="text-sm text-on-surface">
                  سيتم توليد Signing Secret تلقائياً للتحقق من صحة الإشعارات. استخدمه للتحقق من توقيع HMAC في header: x-navapay-signature
                </p>
              </div>
            </div>
          </div>
        </div>
    </Dialog>
  );
}
