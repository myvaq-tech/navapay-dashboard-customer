import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router';
import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import { useToast } from '../contexts/ToastContext';
import { transactionsService, Transaction, getErrorMessage } from '../services';
import { Icon } from '@/react-app/components/ui/Icon';

interface TransactionState {
  amount?: number;
  customerName?: string;
  customerPhone?: string;
  transactionId?: string;
  timestamp?: string;
  fee?: number;
  netAmount?: number;
}

export default function POSSuccess() {
  const navigate = useNavigate();
  const location = useLocation();

  // Get transaction data from navigation state or use default
  const transactionState = location.state as TransactionState | undefined;
  // تفاصيل الدفعة من GET /merchant/transactions/:id لاستكمال ما لم يُمرَّر (اسم العميل، المبلغ، الوقت)
  const [fetched, setFetched] = useState<Transaction | null>(null);
  const { showToast } = useToast();
  // showToast في ref كي لا يُعاد جلب العملية إذا تغيّرت هويته
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const stateTransactionId = transactionState?.transactionId;
  const needsDetails = !!stateTransactionId && (!transactionState?.amount || !transactionState?.customerName);

  useEffect(() => {
    if (!stateTransactionId || !needsDetails) return;
    let cancelled = false;
    transactionsService.getById(stateTransactionId)
      .then((tx) => { if (!cancelled) setFetched(tx); })
      .catch((error) => {
        // نُبقي القيم الاحتياطية المعروضة، لكن نُخبر المستخدم أن التفاصيل لم تُحمَّل
        if (!cancelled) showToastRef.current('warning', getErrorMessage(error, 'تعذّر تحميل تفاصيل العملية'), 6000);
      });
    return () => { cancelled = true; };
  }, [stateTransactionId, needsDetails]);

  const timestamp = transactionState?.timestamp || fetched?.createdAt;

  const transaction = {
    amount: transactionState?.amount || fetched?.amount || 0,
    customerName: transactionState?.customerName || fetched?.customerName || 'عميل',
    // No invented values: a missing time / reference is shown as "—"
    time: timestamp ? new Date(timestamp).toLocaleString('ar-SY-u-nu-latn') : '—',
    reference: transactionState?.transactionId || fetched?.id || '—',
    fee: transactionState?.fee || 0,
    netAmount: transactionState?.netAmount || transactionState?.amount || fetched?.amount || 0
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  return (
    <div className="bg-surface-container-low p-4 flex items-center justify-center">
      <BackButton to="/pos" label="نقاط البيع" />
      <div className="w-full max-w-md">
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-8 text-center animate-scaleIn">
          {/* Success Animation */}
          <div className="relative mb-6">
            <div className="w-32 h-32 mx-auto bg-success rounded-full flex items-center justify-center animate-scaleIn">
              <Icon name="check" size={64} className="text-on-success" />
            </div>
            {/* Confetti effect could be added here */}
          </div>

          <h1 className="text-3xl font-bold text-on-surface mb-2">
            تم الدفع بنجاح! 🎉
          </h1>

          <div className="my-8 space-y-3">
            <div className="bg-surface-container-low rounded-np-md p-4">
              <p className="text-sm text-on-surface-variant mb-1">المبلغ</p>
              <p className="text-3xl font-bold text-on-surface font-numbers">
                {formatCurrency(transaction.amount)}
              </p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-3 text-start">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm text-on-surface-variant">من:</span>
                <span className="font-medium text-on-surface">{transaction.customerName}</span>
              </div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm text-on-surface-variant">الوقت:</span>
                <span className="font-medium text-on-surface font-numbers">{transaction.time}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-on-surface-variant">المرجع:</span>
                <span className="font-medium text-on-surface font-mono">{transaction.reference}</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                fullWidth
                leftIcon={<Icon name="print" size={20} />}
                onClick={() => window.print()}
              >
                طباعة
              </Button>
              <Button
                variant="outline"
                fullWidth
                leftIcon={<Icon name="share" size={20} />}
                onClick={async () => {
                  if (navigator.share) {
                    try {
                      await navigator.share({
                        title: 'إيصال دفع NavaPay',
                        text: `تم دفع ${formatCurrency(transaction.amount)}${transaction.reference !== '—' ? ` - المرجع: ${transaction.reference}` : ''}`,
                      });
                    } catch {
                      // User cancelled share
                    }
                  } else {
                    navigator.clipboard.writeText(
                      `إيصال دفع NavaPay\nالمبلغ: ${formatCurrency(transaction.amount)}\nالمرجع: ${transaction.reference}\nالتاريخ: ${transaction.time}`
                    );
                  }
                }}
              >
                مشاركة
              </Button>
            </div>

            <Button
              fullWidth
              size="lg"
              onClick={() => navigate('/pos')}
              leftIcon={<Icon name="check" size={20} />}
            >
              عملية جديدة
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
