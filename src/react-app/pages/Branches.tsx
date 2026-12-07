import { useState, useEffect } from 'react';

import Button from '@/react-app/components/Button';
import AddBranchModal from '@/react-app/components/AddBranchModal';
import { branchesService, employeesService, Branch, BranchStats, CreateBranchDto, getErrorMessage } from '../services';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router';
import { Icon } from '@/react-app/components/ui/Icon';

export default function Branches() {
  const { isEnterprise } = useAuth();
  const { showToast } = useToast();
  const [branches, setBranches] = useState<Branch[]>([]);
  // Per-branch stats from GET /merchant/branches/:id/stats (sales are all-time completed net sales)
  const [branchStats, setBranchStats] = useState<Record<string, BranchStats>>({});
  // Employee id -> name, to resolve managerEmployeeId (the branches API does not return managerName)
  const [employeeNames, setEmployeeNames] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  // Load branches
  useEffect(() => {
    const loadBranches = async () => {
      if (!isEnterprise) {
        setIsLoading(false);
        return;
      }

      try {
        const [data, employeesResponse] = await Promise.all([
          branchesService.list(),
          employeesService.list(),
        ]);
        const names = Object.fromEntries((employeesResponse.data || []).map(e => [e.id, e.name]));
        setEmployeeNames(names);
        const statsEntries = await Promise.all(
          data.map(async (branch) => [branch.id, await branchesService.getStats(branch.id)] as const)
        );
        const statsMap: Record<string, BranchStats> = Object.fromEntries(statsEntries);
        setBranchStats(statsMap);
        setBranches(data.map(branch => ({
          ...branch,
          // The list API has no employeesCount; stats return the branch's active employees
          employeesCount: statsMap[branch.id]?.employeesCount ?? branch.employeesCount,
          managerName: branch.managerName || (branch.managerEmployeeId ? names[branch.managerEmployeeId] : undefined),
        })));
      } catch (error) {
        console.error('Failed to load branches:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadBranches();
  }, [isEnterprise]);

  const handleAddBranch = async (branchData: {
    name: string;
    address: string;
    phone: string;
    manager: string;
  }) => {
    try {
      const createData: CreateBranchDto = {
        name: branchData.name,
        code: branchData.name.substring(0, 3).toUpperCase() + Date.now().toString().slice(-4),
        address: branchData.address,
        phone: branchData.phone || undefined,
        managerEmployeeId: branchData.manager || undefined
      };

      const newBranch = await branchesService.create(createData);
      setBranches([
        ...branches,
        {
          ...newBranch,
          managerName: newBranch.managerName || (newBranch.managerEmployeeId ? employeeNames[newBranch.managerEmployeeId] : undefined),
        },
      ]);
      setIsAddModalOpen(false);
      showToast('success', 'تمت إضافة الفرع بنجاح');
    } catch (error) {
      console.error('Failed to create branch:', error);
      showToast('error', getErrorMessage(error, 'فشل في إضافة الفرع'));
    }
  };

  if (!isEnterprise) {
    return (
      <>
        <div className="max-w-2xl mx-auto text-center py-16">
          <div className="w-20 h-20 bg-ink-surface rounded-full flex items-center justify-center mx-auto mb-6">
            <Icon name="workspace_premium" size={40} className="text-on-ink-surface" />
          </div>
          <h2 className="text-3xl font-bold text-on-surface mb-4">ميزة مخصصة للباقة Enterprise</h2>
          <p className="text-lg text-on-surface-variant mb-8">
            إدارة الفروع متاحة فقط في الباقة Enterprise. قم بالترقية للاستفادة من هذه الميزة.
          </p>
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-8">
            <h3 className="font-bold text-on-surface mb-4">ما الذي ستحصل عليه؟</h3>
            <ul className="text-start space-y-3 text-on-surface">
              <li className="flex items-start gap-3">
                <span className="text-success text-xl">✓</span>
                <span>إضافة فروع متعددة لعملك</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-success text-xl">✓</span>
                <span>تعيين مديرين وموظفين لكل فرع</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-success text-xl">✓</span>
                <span>تتبع أداء ومبيعات كل فرع</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-success text-xl">✓</span>
                <span>تقارير مفصلة لكل فرع على حدة</span>
              </li>
            </ul>
          </div>
          <Button size="lg" disabled>
            الترقية للباقة Enterprise (قريباً)
          </Button>
        </div>
      </>
    );
  }

  // Filter branches
  const filteredBranches = branches.filter(branch => {
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        branch.name.toLowerCase().includes(query) ||
        branch.address.toLowerCase().includes(query) ||
        (branch.phone && branch.phone.includes(query)) ||
        (branch.managerName && branch.managerName.toLowerCase().includes(query))
      );
    }
    return true;
  });

  // Calculate stats
  const totalBranches = branches.length;
  const totalEmployees = branches.reduce((sum, b) => sum + b.employeesCount, 0);
  const branchSales = (id: string) => branchStats[id]?.monthSales || 0;
  // Sum of the per-branch stats totals
  const totalSales = branches.reduce((sum, b) => sum + branchSales(b.id), 0);
  // Best branch = highest sales in the stats (falls back to the first branch when there are no sales)
  const topBranch = branches.length
    ? branches.reduce((best, b) => (branchSales(b.id) > branchSales(best.id) ? b : best), branches[0])
    : null;

  return (
    <>
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-ink-surface rounded-full flex items-center justify-center">
                <Icon name="apartment" size={28} className="text-on-ink-surface" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-on-surface">الفروع</h1>
                <p className="text-on-surface-variant">إدارة فروع العمل</p>
              </div>
            </div>
            <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setIsAddModalOpen(true)}>
              إضافة فرع
            </Button>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="apartment" size={20} className="text-primary" />
                <p className="text-sm text-on-surface">إجمالي الفروع</p>
              </div>
              <p className="text-3xl font-bold text-primary font-numbers">{totalBranches}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-success/20">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="group" size={20} className="text-success" />
                <p className="text-sm text-on-surface">إجمالي الموظفين</p>
              </div>
              <p className="text-3xl font-bold text-success font-numbers">{totalEmployees}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="attach_money" size={20} className="text-success" />
                <p className="text-sm text-on-surface">إجمالي المبيعات</p>
              </div>
              <p className="text-2xl font-bold text-success font-numbers">{formatCurrency(totalSales)}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="trending_up" size={20} className="text-on-surface" />
                <p className="text-sm text-on-surface">أفضل فرع</p>
              </div>
              <p className="text-lg font-bold text-on-surface truncate">{topBranch?.name || '-'}</p>
              <p className="text-sm text-on-surface-variant font-numbers">{topBranch && branchStats[topBranch.id] ? formatCurrency(branchSales(topBranch.id)) : '-'}</p>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="relative">
            <Icon name="search" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم، العنوان، أو رقم الهاتف..."
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
            />
          </div>
        </div>

        {/* Branches Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {isLoading ? (
            <div className="col-span-full flex items-center justify-center py-16">
              <Icon name="progress_activity" size={48} className="animate-spin text-primary" />
            </div>
          ) : filteredBranches.length === 0 ? (
            <div className="col-span-full">
              <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-16 text-center">
                <Icon name="apartment" size={64} className="mx-auto text-outline mb-4" />
                <h3 className="text-xl font-bold text-on-surface mb-2">
                  {searchQuery ? 'لا توجد نتائج' : 'لا يوجد فروع بعد'}
                </h3>
                <p className="text-on-surface-variant mb-6">
                  {searchQuery ? 'جرب البحث بكلمات مختلفة' : 'ابدأ بإضافة فرعك الأول'}
                </p>
                {!searchQuery && (
                  <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setIsAddModalOpen(true)}>
                    إضافة فرع
                  </Button>
                )}
              </div>
            </div>
          ) : (
            filteredBranches.map((branch) => (
              <BranchCard key={branch.id} branch={branch} sales={branchStats[branch.id]?.monthSales} />
            ))
          )}
        </div>
      </div>

      {/* Add Branch Modal */}
      <AddBranchModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={handleAddBranch}
      />
    </>
  );
}

function BranchCard({ branch, sales }: { branch: Branch; sales?: number }) {
  return (
    <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest transition-all overflow-hidden">
      {/* Header */}
      <div className={`p-6 ${branch.isMain ? 'bg-surface-container-low' : 'bg-surface-container-low'}`}>
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
              branch.isMain ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant'
            }`}>
              <Icon name="apartment" size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-on-surface flex items-center gap-2">
                {branch.name}
                {branch.isMain && (
                  <Icon name="star" size={16} className="text-primary fill-primary" />
                )}
              </h3>
              {branch.isMain && (
                <span className="text-xs text-primary font-medium">الفرع الرئيسي</span>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex items-start gap-2 text-on-surface">
            <Icon name="location_on" size={16} className="flex-shrink-0 mt-0.5" />
            <span>{branch.address}</span>
          </div>
          {branch.phone && (
            <div className="flex items-center gap-2 text-on-surface">
              <Icon name="call" size={16} className="flex-shrink-0" />
              <span className="font-numbers"><bdi>{branch.phone}</bdi></span>
            </div>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="p-6 border-t border-outline-variant">
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div className="text-center p-3 bg-surface-container-low rounded-np-md">
            <p className="text-xs text-on-surface-variant mb-1">عدد الموظفين</p>
            <p className="text-2xl font-bold text-primary font-numbers">{branch.employeesCount}</p>
          </div>
          <div className="text-center p-3 bg-surface-container-low rounded-np-md">
            <p className="text-xs text-on-surface-variant mb-1">المبيعات الشهرية</p>
            {/* Branch stats total (GET /merchant/branches/:id/stats) */}
            <p className="text-lg font-bold text-success font-numbers">
              {sales !== undefined ? new Intl.NumberFormat('ar-SY-u-nu-latn').format(sales) + ' ل.س' : '-'}
            </p>
          </div>
        </div>

        {/* Manager */}
        <div className="mb-4 p-3 bg-surface-container-low rounded-np-md">
          <p className="text-xs text-on-surface-variant mb-1">المدير المسؤول</p>
          <p className="font-medium text-on-surface">{branch.managerName || 'غير محدد'}</p>
        </div>

        {/* Actions */}
        <Link to={`/branches/${branch.id}`}>
          <Button variant="outline" size="sm" fullWidth leftIcon={<Icon name="keyboard_arrow_right" size={16} />}>
            عرض التفاصيل
          </Button>
        </Link>
      </div>
    </div>
  );
}
