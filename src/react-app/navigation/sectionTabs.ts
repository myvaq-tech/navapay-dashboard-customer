import type { SectionTab } from '../components/SectionTabs';

/** «العملاء» group: same labels, order and Enterprise gating as the original Customers sub-tabs. */
export const getCustomerSectionTabs = (isEnterprise: boolean): SectionTab[] => {
  const tabs: SectionTab[] = [{ label: 'العملاء', path: '/customers' }];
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

/** «الفواتير» group: same labels and order as the original Invoices sub-tabs. */
export const invoiceSectionTabs: SectionTab[] = [
  { label: 'كل الفواتير', path: '/invoices' },
  { label: 'الدورية', path: '/invoices/recurring' },
  { label: 'روابط الدفع', path: '/invoices/payment-links' },
];
