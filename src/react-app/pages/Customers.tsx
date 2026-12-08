import { useState, useEffect, useCallback } from 'react';

import Button from '@/react-app/components/Button';
import AddCustomerModal from '@/react-app/components/AddCustomerModal';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { useToast } from '@/react-app/contexts/ToastContext';
import { useAuth } from '@/react-app/contexts/AuthContext';
import { customersService, Customer, CreateCustomerDto, getErrorMessage } from '@/react-app/services';
import { Link, useLocation } from 'react-router';
import { Icon } from '@/react-app/components/ui/Icon';

const getSubTabs = (isEnterprise: boolean) => {
  const tabs = [
    { label: 'العملاء', path: '/customers' },
  ];
  if (isEnterprise) {
    tabs.push(
      { label: 'الموظفين', path: '/employees' },
      { label: 'الفروع', path: '/branches' },
      { label: 'الرواتب', path: '/payroll' },
      { label: 'المطورين', path: '/developers' },
    );
  }
  return tabs;
};

export default function Customers() {
  const { showToast } = useToast();
  const { isEnterprise } = useAuth();
  const location = useLocation();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'name' | 'totalSpent' | 'lastTransaction'>('name');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  // Total customer count from the backend pagination (null when unavailable)
  const [totalCount, setTotalCount] = useState<number | null>(null);
  // Failed list request (message): shown as an error state with retry instead of an empty list
  const [loadError, setLoadError] = useState<string | null>(null);

  const subTabs = getSubTabs(isEnterprise);

  const fetchCustomers = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const sortField = sortBy === 'lastTransaction' ? 'lastTransactionAt' : sortBy;
      const response = await customersService.list({
        page,
        limit: 20,
        search: searchQuery || undefined,
        sortBy: sortField,
        sortOrder: sortBy === 'name' ? 'ASC' : 'DESC',
      });

      // Backend has no sorting: sort the current page on the client
      const sorted = [...(response.data || [])].sort((a, b) =>
        sortBy === 'name'
          ? a.name.localeCompare(b.name, 'ar')
          : sortBy === 'totalSpent'
            ? b.totalSpent - a.totalSpent
            : new Date(b.lastTransactionAt || 0).getTime() - new Date(a.lastTransactionAt || 0).getTime()
      );
      setCustomers(sorted);
      setTotalPages(response.totalPages || 1);
      setTotalCount(response.success ? response.total ?? null : null);
    } catch (error) {
      // Error state (with retry) and "—" KPIs instead of an empty list with zeros
      setCustomers([]);
      setTotalPages(1);
      setTotalCount(null);
      setLoadError(getErrorMessage(error, 'فشل في تحميل العملاء'));
    } finally {
      setIsLoading(false);
    }
  }, [page, searchQuery, sortBy]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('ar-SY-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const handleAddCustomer = async (customerData: { name: string; phone: string; email: string }) => {
    try {
      const newCustomerData: CreateCustomerDto = {
        name: customerData.name,
        phone: customerData.phone,
        email: customerData.email || undefined,
      };

      await customersService.create(newCustomerData);
      showToast('success', `تم إضافة العميل ${customerData.name} بنجاح`);
      setIsAddModalOpen(false);
      fetchCustomers();
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إضافة العميل'), 6000);
      // Rethrow so AddCustomerModal stays open with the user's input intact.
      throw error;
    }
  };

  // Calculate stats from loaded customers (the backend has no aggregate endpoint);
  // the customer count comes from the backend pagination total
  const loadedCustomers = customers.length;
  const totalCustomers = totalCount ?? loadedCustomers;
  const totalRevenue = customers.reduce((sum, c) => sum + c.totalSpent, 0);
  const averageSpent = loadedCustomers > 0 ? totalRevenue / loadedCustomers : 0;
  const topCustomer = customers.length > 0
    ? customers.reduce((top, c) => c.totalSpent > top.totalSpent ? c : top, customers[0])
    : null;

  if (isLoading && customers.length === 0) {
    return (
      <>
        <div className="animate-fadeIn">
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-ink-surface rounded-full flex items-center justify-center">
                <Icon name="group" size={28} className="text-on-ink-surface" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-on-surface">العملاء</h1>
                <p className="text-on-surface-variant">إدارة وتتبع عملائك</p>
              </div>
            </div>
          </div>
          <SkeletonTable rows={8} />
        </div>
      </>
    );
  }

  return (
    <>
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-ink-surface rounded-full flex items-center justify-center">
                <Icon name="group" size={28} className="text-on-ink-surface" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-on-surface">العملاء</h1>
                <p className="text-on-surface-variant">إدارة وتتبع عملائك</p>
              </div>
            </div>
            <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setIsAddModalOpen(true)}>
              إضافة عميل
            </Button>
          </div>

          {/* Sub-navigation tabs */}
          {subTabs.length > 1 && (
            <div className="flex gap-1 mb-5 bg-surface-container p-1 rounded-np-md overflow-x-auto">
              {subTabs.map(tab => (
                <Link
                  key={tab.path}
                  to={tab.path}
                  className={`px-4 py-2 rounded-np-sm font-medium whitespace-nowrap transition-all text-sm ${
                    location.pathname === tab.path
                      ? 'bg-surface-container-lowest text-primary '
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                </Link>
              ))}
            </div>
          )}

          {/* Stats Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-surface-container-low rounded-np-md p-4">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="group" size={18} className="text-primary" />
                <p className="text-xs text-on-surface-variant">إجمالي العملاء</p>
              </div>
              <p className="text-2xl font-bold text-primary font-numbers">{loadError ? '—' : totalCustomers}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="attach_money" size={18} className="text-success" />
                <p className="text-xs text-on-surface-variant">إجمالي الإيرادات</p>
              </div>
              <p className="text-xl font-bold text-success font-numbers">{loadError ? '—' : formatCurrency(totalRevenue)}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="shopping_bag" size={18} className="text-on-surface-variant" />
                <p className="text-xs text-on-surface-variant">متوسط الإنفاق</p>
              </div>
              <p className="text-xl font-bold text-on-surface-variant font-numbers">{loadError ? '—' : formatCurrency(averageSpent)}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="trending_up" size={18} className="text-on-surface-variant" />
                <p className="text-xs text-on-surface-variant">أفضل عميل</p>
              </div>
              <p className="text-sm font-bold text-on-surface-variant truncate">{topCustomer?.name || '-'}</p>
              <p className="text-xs text-on-surface-variant font-numbers">{topCustomer ? formatCurrency(topCustomer.totalSpent) : '-'}</p>
            </div>
          </div>
        </div>

        {/* Filters and Search */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-6 mb-6">
          <div className="flex flex-col md:flex-row gap-3">
            {/* Search */}
            <div className="flex-1 relative">
              <Icon name="search" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالاسم، الجوال، أو البريد الإلكتروني..."
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
              />
            </div>

            {/* Sort */}
            <div className="md:w-48">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'name' | 'totalSpent' | 'lastTransaction')}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
              >
                <option value="name">الترتيب: الاسم</option>
                <option value="totalSpent">الترتيب: الإنفاق</option>
                <option value="lastTransaction">الترتيب: آخر تعامل</option>
              </select>
            </div>
          </div>
        </div>

        {/* Customers List */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden animate-slideUp">
          {loadError ? (
            <EmptyState
              icon="error"
              title="تعذّر تحميل العملاء"
              description={loadError}
              actionLabel="إعادة المحاولة"
              onAction={fetchCustomers}
            />
          ) : customers.length === 0 ? (
            searchQuery ? (
              <EmptyState
                icon="search"
                title="لا توجد نتائج"
                description="جرب البحث بكلمات مختلفة أو تحقق من الإملاء"
              />
            ) : (
              <EmptyState
                icon="group"
                title="لا يوجد عملاء بعد"
                description="ابدأ بإضافة عميلك الأول لتتبع مبيعاتك وعلاقاتك معهم"
                actionLabel="إضافة عميل"
                onAction={() => setIsAddModalOpen(true)}
              />
            )
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-outline-variant">
                      <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">العميل</th>
                      <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">معلومات الاتصال</th>
                      <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">إجمالي الإنفاق</th>
                      <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">العمليات</th>
                      <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">آخر تعامل</th>
                      <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {customers.map((customer) => (
                      <tr key={customer.id} className="hover:bg-surface-container-low transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-surface-container-low rounded-full flex items-center justify-center flex-shrink-0">
                              <span className="text-primary font-bold text-lg">
                                {customer.name.charAt(0)}
                              </span>
                            </div>
                            <div>
                              <p className="font-bold text-on-surface">{customer.name}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-sm text-on-surface-variant">
                              <Icon name="call" size={14} />
                              <span className="font-numbers"><bdi>{customer.phone}</bdi></span>
                            </div>
                            {customer.email && (
                              <div className="flex items-center gap-2 text-sm text-on-surface-variant">
                                <Icon name="mail" size={14} />
                                <span>{customer.email}</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-bold text-on-surface font-numbers">
                            {formatCurrency(customer.totalSpent)}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-on-surface font-numbers">{customer.transactionsCount}</p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm text-on-surface-variant">{formatDate(customer.lastTransactionAt)}</p>
                        </td>
                        <td className="px-6 py-4">
                          <Link
                            to={`/customers/${customer.id}`}
                            className="inline-flex items-center gap-1 text-primary hover:text-primary font-medium transition-colors"
                          >
                            <span>التفاصيل</span>
                            <Icon name="keyboard_arrow_right" size={16} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 p-4 border-t border-outline-variant">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page === 1}
                    onClick={() => setPage(p => p - 1)}
                  >
                    السابق
                  </Button>
                  <span className="text-sm text-on-surface-variant">
                    صفحة {page} من {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page === totalPages}
                    onClick={() => setPage(p => p + 1)}
                  >
                    التالي
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Add Customer Modal */}
      <AddCustomerModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={handleAddCustomer}
      />
    </>
  );
}
