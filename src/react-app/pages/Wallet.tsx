import { useState, useEffect } from 'react';
import { Link } from 'react-router';
import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import LoadingSpinner, { SkeletonList } from '@/react-app/components/LoadingSpinner';
import { useToast } from '@/react-app/contexts/ToastContext';
import { useLoading } from '@/react-app/hooks/useLoading';
import { useVisiblePolling } from '@/react-app/hooks/useVisiblePolling';
import { walletService, Wallet as WalletType, WalletTransaction, BankAccount, getErrorMessage } from '@/react-app/services';
import { Icon } from '@/react-app/components/ui/Icon';
import Dialog from '@/react-app/components/ui/Dialog';
import { LRM } from '@/react-app/components/ui/bidi';

export default function Wallet() {
  const { showToast } = useToast();
  const [wallet, setWallet] = useState<WalletType | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [showAddAccountModal, setShowAddAccountModal] = useState(false);
  // A failed wallet request shows a full error state (never a fake 0 balance); the other two sections fail independently
  const [walletError, setWalletError] = useState<string | null>(null);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [walletData, transactionsData, accountsData] = await Promise.allSettled([
          walletService.getWallet(),
          walletService.getTransactions('default', { limit: 5 }),
          walletService.getBankAccounts(),
        ]);

        if (walletData.status === 'fulfilled') {
          setWallet(walletData.value);
          setWalletError(null);
        } else {
          setWalletError(getErrorMessage(walletData.reason, 'تعذّر تحميل رصيد المحفظة'));
        }
        if (transactionsData.status === 'fulfilled') {
          setTransactions(transactionsData.value.data || []);
          setTransactionsError(null);
        } else {
          setTransactionsError(getErrorMessage(transactionsData.reason, 'تعذّر تحميل آخر الحركات'));
        }
        if (accountsData.status === 'fulfilled') {
          setBankAccounts(accountsData.value);
          setAccountsError(null);
        } else {
          setAccountsError(getErrorMessage(accountsData.reason, 'تعذّر تحميل الحسابات البنكية'));
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [reloadKey]);

  // Background refresh (balance + recent 5 movements; bank accounts are not polled): no spinner, never wipes data, silent on failure.
  // The wallet is always fetched first and its fresh id is used for the movements, so it also works when the initial load failed (wallet === null).
  const pollWallet = async (isCurrent: () => boolean) => {
    const fresh = await walletService.getWallet();
    if (!fresh?.id) throw new Error('wallet id missing');
    const [movements] = await Promise.allSettled([walletService.getTransactions(fresh.id, { limit: 5 })]);
    if (!isCurrent()) return;
    // Self-healing: a successful refresh clears an earlier initial-load error
    setWallet(fresh);
    setWalletError(null);
    if (movements.status === 'rejected') throw movements.reason;
    setTransactions(movements.value.data || []);
    setTransactionsError(null);
  };

  const { showFailureNotice, lastUpdatedAt } = useVisiblePolling({
    tick: pollWallet,
    enabled: !isLoading,
    resetKey: reloadKey,
  });

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return {
      date: date.toLocaleDateString('ar-SY-u-nu-latn', { month: 'short', day: 'numeric' }),
      time: date.toLocaleTimeString('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit' })
    };
  };

  const handleAddAccount = async (data: { bankCode: string; bankName: string; accountNumber: string; accountHolder: string }) => {
    try {
      const newAccount = await walletService.addBankAccount(data);
      setBankAccounts([...bankAccounts, newAccount]);
      // The list failed to load earlier: reload it so it is complete, not just the new account
      if (accountsError) setReloadKey((k) => k + 1);
      setShowAddAccountModal(false);
      showToast('success', 'تم إضافة الحساب البنكي بنجاح');
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إضافة الحساب البنكي'), 6000);
    }
  };

  const handleDeposit = async (amount: number, bankAccountId: string) => {
    // Backend minimum deposit is 10,000 SYP
    if (!(amount >= 10000)) {
      showToast('error', `الحد الأدنى للإيداع ${formatCurrency(10000)}`);
      return;
    }
    try {
      await walletService.deposit({ amount, bankAccountId });
      showToast('success', `تم إنشاء طلب إيداع بقيمة ${formatCurrency(amount)}`);
      setShowDepositModal(false);
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إنشاء طلب الإيداع'), 6000);
      return;
    }
    await refreshWalletAfterRequest();
  };

  const handleWithdraw = async (amount: number, bankAccountId: string) => {
    // Backend minimum withdrawal is 50,000 SYP
    if (!(amount >= 50000)) {
      showToast('error', `الحد الأدنى للسحب ${formatCurrency(50000)}`);
      return;
    }
    try {
      await walletService.transferToBank({ amount, bankAccountId });
      showToast('success', `تم إنشاء طلب سحب بقيمة ${formatCurrency(amount)}`);
      setShowWithdrawModal(false);
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إنشاء طلب السحب'), 6000);
      return;
    }
    await refreshWalletAfterRequest();
  };

  // The deposit/withdraw request already succeeded: a failed balance refresh must not be reported as a failed request
  const refreshWalletAfterRequest = async () => {
    try {
      setWallet(await walletService.getWallet());
    } catch (error) {
      showToast('warning', getErrorMessage(error, 'تم تنفيذ الطلب لكن تعذّر تحديث الرصيد'), 6000);
    }
  };

  if (isLoading) {
    return (
      <div className="bg-surface-container-low p-4 md:p-6">
        <SkeletonList />
      </div>
    );
  }

  if (walletError) {
    return (
      <div className="bg-surface-container-low p-4 md:p-6">
        <EmptyState
          icon="error"
          title="تعذّر تحميل المحفظة"
          description={walletError}
          actionLabel="إعادة المحاولة"
          onAction={() => setReloadKey((k) => k + 1)}
        />
      </div>
    );
  }

  const balance = wallet?.balance || 0;

  return (
    <div className="bg-surface-container-low">
      {/* Header */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mx-4 md:mx-6 mt-4 md:mt-6 p-4 md:p-6 animate-fadeIn">
        <h1 className="text-2xl md:text-3xl font-bold text-on-surface mb-1">المحفظة</h1>
        <p className="text-on-surface-variant text-sm">إدارة رصيدك وحساباتك البنكية</p>
        {/* Auto-refresh keeps failing: subtle note only (no toast); the data on screen is the last good data */}
        {showFailureNotice && (
          <p className="mt-2 text-xs text-on-surface-variant">
            تعذّر التحديث التلقائي
            {lastUpdatedAt && (
              <>
                {' • آخر تحديث '}
                <bdi className="font-numbers">{lastUpdatedAt.toLocaleTimeString('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}</bdi>
              </>
            )}
          </p>
        )}
      </div>

      <div className="p-4 md:p-6">
        {/* Balance Card */}
        <div className="bg-ink-surface rounded-np-lg p-6 md:p-8 text-on-ink-surface mb-4 md:mb-6 animate-slideUp">
          <div className="flex items-start justify-between mb-8">
            <div>
              <p className="text-on-ink-surface/70 text-sm mb-2">الرصيد الحالي</p>
              <p className="text-4xl md:text-5xl font-bold font-numbers mb-4">
                {formatCurrency(balance)}
              </p>
            </div>
            <div className="w-16 h-16 bg-on-ink-surface/15 rounded-full flex items-center justify-center">
              <Icon name="wallet" size={32} className="text-on-ink-surface" />
            </div>
          </div>

          <div className="flex gap-3">
            <Button
              variant="inverse"
              className="flex-1"
              leftIcon={<Icon name="upload" size={20} />}
              onClick={() => setShowWithdrawModal(true)}
              disabled
              title="غير متاح حالياً: لا يوجد سحب لمحفظة التاجر في النواة بعد"
              aria-describedby="wallet-coming-soon"
            >
              سحب (قريباً)
            </Button>
            <Button
              variant="inverse"
              className="flex-1"
              leftIcon={<Icon name="download" size={20} />}
              onClick={() => setShowDepositModal(true)}
              disabled
              title="غير متاح حالياً: لا يوجد إيداع لمحفظة التاجر في النواة بعد"
              aria-describedby="wallet-coming-soon"
            >
              إيداع (قريباً)
            </Button>
          </div>
          {/* Visible reason (the title tooltip is invisible on touch) */}
          <p id="wallet-coming-soon" className="mt-2 type-body-small text-on-ink-surface-variant">
            السحب والإيداع غير متاحين حالياً لمحفظة التاجر
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
          {/* Recent Transactions */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-6 animate-slideUp">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-on-surface">آخر الحركات</h3>
              <Link to="/wallet/history" className="inline-flex items-center gap-1 text-sm text-primary hover:text-primary font-medium">
                عرض الكل
                <Icon name="keyboard_arrow_right" size={20} />
              </Link>
            </div>

            <div className="space-y-3">
              {transactionsError ? (
                <EmptyState
                  icon="error"
                  title="تعذّر تحميل الحركات"
                  description={transactionsError}
                  actionLabel="إعادة المحاولة"
                  onAction={() => setReloadKey((k) => k + 1)}
                />
              ) : transactions.length === 0 ? (
                <EmptyState
                  icon="wallet"
                  title="لا توجد حركات"
                  description="ستظهر هنا حركات المحفظة الأخيرة"
                />
              ) : (
                transactions.map(transaction => {
                  const { date, time } = formatDateTime(transaction.createdAt);
                  return (
                    <div key={transaction.id} className="flex items-center justify-between p-3 hover:bg-surface-container-low rounded-np-md transition-colors">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          transaction.type === 'credit' ? 'bg-success-container text-success' : 'bg-error-container text-error'
                        }`}>
                          {transaction.type === 'credit' ? (
                            <Icon name="trending_up" size={20} />
                          ) : (
                            <Icon name="trending_down" size={20} />
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-on-surface text-sm">{transaction.description}</p>
                          <p className="text-xs text-on-surface-variant font-numbers">{date} • {time}</p>
                        </div>
                      </div>
                      <p className={`font-bold font-numbers text-sm ${
                        transaction.type === 'credit' ? 'text-success' : 'text-error'
                      }`}>
                        {LRM}{transaction.type === 'credit' ? '+' : '-'}{formatCurrency(transaction.amount)}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Bank Accounts */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-6 animate-slideUp">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-on-surface">الحسابات البنكية</h3>
              <button
                onClick={() => setShowAddAccountModal(true)}
                className="flex items-center gap-2 text-sm text-primary hover:text-primary font-medium"
              >
                <Icon name="add" size={16} />
                إضافة حساب
              </button>
            </div>

            <div className="space-y-3">
              {accountsError ? (
                <EmptyState
                  icon="error"
                  title="تعذّر تحميل الحسابات"
                  description={accountsError}
                  actionLabel="إعادة المحاولة"
                  onAction={() => setReloadKey((k) => k + 1)}
                />
              ) : bankAccounts.length === 0 ? (
                <EmptyState
                  icon="credit_card"
                  title="لا توجد حسابات"
                  description="أضف حساباً بنكياً لتتمكن من السحب"
                  actionLabel="إضافة حساب"
                  onAction={() => setShowAddAccountModal(true)}
                />
              ) : (
                bankAccounts.map(account => (
                  <div key={account.id} className="p-4 bg-surface-container-low border border-outline-variant rounded-np-md hover:border-outline-variant transition-colors">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-surface-container rounded-full flex items-center justify-center">
                          <Icon name="credit_card" size={24} className="text-primary" />
                        </div>
                        <div>
                          <p className="font-bold text-on-surface">{account.bankName}</p>
                          <p className="text-sm text-on-surface-variant font-numbers">•••• {account.accountNumber?.slice(-4)}</p>
                        </div>
                      </div>
                      {account.isDefault && (
                        <span className="bg-success-container text-success text-xs px-2.5 py-1 rounded-np-sm font-medium">
                          افتراضي
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {showWithdrawModal && (
        <WithdrawModal
          balance={wallet?.availableBalance ?? balance}
          bankAccounts={bankAccounts}
          onClose={() => setShowWithdrawModal(false)}
          onSubmit={handleWithdraw}
        />
      )}

      {showDepositModal && (
        <DepositModal
          bankAccounts={bankAccounts}
          onClose={() => setShowDepositModal(false)}
          onSubmit={handleDeposit}
        />
      )}

      {showAddAccountModal && (
        <AddAccountModal
          onClose={() => setShowAddAccountModal(false)}
          onSubmit={handleAddAccount}
        />
      )}
    </div>
  );
}

function WithdrawModal({
  balance,
  bankAccounts,
  onClose,
  onSubmit,
}: {
  balance: number;
  bankAccounts: BankAccount[];
  onClose: () => void;
  onSubmit: (amount: number, bankAccountId: string) => Promise<void>;
}) {
  const { isLoading, withLoading } = useLoading();
  const [amount, setAmount] = useState('');
  const [selectedAccount, setSelectedAccount] = useState(bankAccounts[0]?.id || '');

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const handleSubmit = async () => {
    await withLoading(onSubmit(Number(amount), selectedAccount));
  };

  return (
    <Dialog open onClose={onClose} title="سحب للبنك" size="md" footer={<>          <Button variant="outline" fullWidth onClick={onClose} disabled={isLoading}>
            إلغاء
          </Button>
          <Button
            fullWidth
            onClick={handleSubmit}
            disabled={!amount || Number(amount) > balance || !selectedAccount || isLoading}
          >
            {isLoading ? (
              <div className="flex items-center justify-center gap-2">
                <LoadingSpinner size="sm" color="text-on-ink-surface" />
                <span>جاري المعالجة...</span>
              </div>
            ) : (
              'طلب السحب'
            )}
          </Button>
        </>}>
        <div className="bg-surface-container-low rounded-np-md p-4 mb-6">
          <p className="text-sm text-on-surface-variant mb-1">الرصيد المتاح</p>
          <p className="text-2xl font-bold text-primary font-numbers">{formatCurrency(balance)}</p>
        </div>

        <div className="space-y-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              المبلغ <span className="text-error">*</span>
            </label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 font-numbers"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              الحساب البنكي <span className="text-error">*</span>
            </label>
            <select
              value={selectedAccount}
              onChange={(e) => setSelectedAccount(e.target.value)}
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            >
              {bankAccounts.map(account => (
                <option key={account.id} value={account.id}>
                  {account.bankName} •••• {account.accountNumber?.slice(-4)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-pending-container rounded-np-md p-3 mb-6">
          <p className="text-sm text-on-surface-variant">
            سيصل المبلغ خلال 1-3 أيام عمل
          </p>
        </div>
    </Dialog>
  );
}

function DepositModal({
  bankAccounts,
  onClose,
  onSubmit,
}: {
  bankAccounts: BankAccount[];
  onClose: () => void;
  onSubmit: (amount: number, bankAccountId: string) => Promise<void>;
}) {
  const { isLoading, withLoading } = useLoading();
  const [amount, setAmount] = useState('');
  const [selectedAccount, setSelectedAccount] = useState(bankAccounts[0]?.id || '');

  const handleSubmit = async () => {
    await withLoading(onSubmit(Number(amount), selectedAccount));
  };

  return (
    <Dialog open onClose={onClose} title="إيداع" size="md" footer={<>          <Button variant="outline" fullWidth onClick={onClose} disabled={isLoading}>
            إلغاء
          </Button>
          <Button
            fullWidth
            onClick={handleSubmit}
            disabled={!amount || Number(amount) <= 0 || !selectedAccount || isLoading}
          >
            {isLoading ? (
              <div className="flex items-center justify-center gap-2">
                <LoadingSpinner size="sm" color="text-on-ink-surface" />
                <span>جاري المعالجة...</span>
              </div>
            ) : (
              'طلب الإيداع'
            )}
          </Button>
        </>}>
        <div className="space-y-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              المبلغ <span className="text-error">*</span>
            </label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 font-numbers"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              الحساب البنكي <span className="text-error">*</span>
            </label>
            {bankAccounts.length > 0 ? (
              <select
                value={selectedAccount}
                onChange={(e) => setSelectedAccount(e.target.value)}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
              >
                {bankAccounts.map(account => (
                  <option key={account.id} value={account.id}>
                    {account.bankName} •••• {account.accountNumber?.slice(-4)}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-sm text-on-surface-variant p-3 bg-surface-container-low rounded-np-md">
                لا توجد حسابات بنكية. أضف حساباً بنكياً أولاً.
              </p>
            )}
          </div>
        </div>

        <div className="bg-surface-container-low rounded-np-md p-3 mb-6">
          <p className="text-sm text-on-surface-variant">
            سيتم إيداع المبلغ في محفظتك بعد التحقق من العملية
          </p>
        </div>
    </Dialog>
  );
}

function AddAccountModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (data: { bankCode: string; bankName: string; accountNumber: string; accountHolder: string }) => Promise<void>;
}) {
  const { isLoading, withLoading } = useLoading();
  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  // قائمة البنوك من GET /banking/banks؛ القائمة الثابتة أدناه احتياطية إذا تعذّر التحميل
  const [supportedBanks, setSupportedBanks] = useState<Array<{ code: string; name: string }>>([]);

  useEffect(() => {
    walletService.getSupportedBanks().then(setSupportedBanks).catch(() => setSupportedBanks([]));
  }, []);

  const handleSubmit = async () => {
    await withLoading(onSubmit({ bankCode, bankName, accountNumber, accountHolder }));
  };

  return (
    <Dialog open onClose={onClose} title="إضافة حساب بنكي" size="md" footer={<>          <Button variant="outline" fullWidth onClick={onClose} disabled={isLoading}>
            إلغاء
          </Button>
          <Button fullWidth onClick={handleSubmit} disabled={!bankCode || !accountNumber || !accountHolder || isLoading}>
            {isLoading ? (
              <div className="flex items-center justify-center gap-2">
                <LoadingSpinner size="sm" color="text-on-ink-surface" />
                <span>جاري الحفظ...</span>
              </div>
            ) : (
              'إضافة الحساب'
            )}
          </Button>
        </>}>
        <div className="space-y-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              اسم البنك <span className="text-error">*</span>
            </label>
            <select
              value={bankCode}
              onChange={(e) => { setBankCode(e.target.value); setBankName(e.target.selectedOptions[0]?.text || ''); }}
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            >
              <option value="">اختر البنك</option>
              {supportedBanks.length > 0 ? (
                supportedBanks.map(bank => (
                  <option key={bank.code} value={bank.code}>{bank.name}</option>
                ))
              ) : (
                <>
                  <option value="cbs">المصرف التجاري السوري</option>
                  <option value="bsib">بنك سورية الدولي الإسلامي</option>
                  <option value="bemo">بنك بيمو السعودي الفرنسي</option>
                </>
              )}
              <option value="other">بنك آخر</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              رقم الحساب <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="1234567890"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 font-numbers"
              dir="ltr"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              اسم صاحب الحساب <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="الاسم كما يظهر في البنك"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            />
          </div>
        </div>
    </Dialog>
  );
}
