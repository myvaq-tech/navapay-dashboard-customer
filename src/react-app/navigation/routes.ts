import { generatePath, matchPath } from 'react-router';

/**
 * Read-only lookup of the dashboard routes, used only by the Header back button, the breadcrumbs and the
 * sidebar active state. Labels are the existing sidebar / sub-tab / back-button labels.
 * The Sidebar `navigation` list and the FloatingNavBar tabs are intentionally not derived from here.
 */
export interface RouteMeta {
  pattern: string;
  label: string;
  /** Pattern of the parent route (its params are filled from the current URL). Absent = top level. */
  parent?: string;
  /** Sidebar item that stays active on this route (defaults to the route's own first segment). */
  section?: string;
  /** The crumb shows the entity name the page reports via `useBreadcrumbLabel`, `label` until then. */
  entity?: boolean;
}

// Static segments are listed before `:id` patterns so `/invoices/create` never matches `/invoices/:id`.
export const routes: RouteMeta[] = [
  { pattern: '/', label: 'الرئيسية' },

  { pattern: '/pos', label: 'نقطة البيع' },
  { pattern: '/pos/success', label: 'تمت العملية', parent: '/pos' },
  { pattern: '/pos/history', label: 'السجل', parent: '/pos' },

  { pattern: '/invoices', label: 'الفواتير' },
  { pattern: '/invoices/create', label: 'فاتورة جديدة', parent: '/invoices' },
  { pattern: '/invoices/recurring', label: 'الفواتير الدورية', parent: '/invoices' },
  { pattern: '/invoices/recurring/:id', label: 'تفاصيل الفاتورة الدورية', parent: '/invoices/recurring', entity: true },
  { pattern: '/invoices/payment-links', label: 'روابط الدفع', parent: '/invoices' },
  { pattern: '/invoices/:id', label: 'تفاصيل الفاتورة', parent: '/invoices', entity: true },
  { pattern: '/invoices/:id/edit', label: 'تعديل', parent: '/invoices/:id' },

  { pattern: '/wallet', label: 'المحفظة' },
  { pattern: '/wallet/history', label: 'سجل المحفظة', parent: '/wallet' },

  { pattern: '/notifications', label: 'الإشعارات' },

  { pattern: '/transactions', label: 'العمليات' },
  { pattern: '/transactions/:id', label: 'تفاصيل العملية', parent: '/transactions', entity: true },

  { pattern: '/reports', label: 'التقارير' },
  { pattern: '/reports/sales', label: 'تقرير المبيعات', parent: '/reports' },
  { pattern: '/reports/daily', label: 'التقرير اليومي', parent: '/reports' },
  { pattern: '/reports/monthly', label: 'التقرير الشهري', parent: '/reports' },
  { pattern: '/reports/yearly', label: 'التقرير السنوي', parent: '/reports' },
  { pattern: '/reports/employees', label: 'تقرير الموظفين', parent: '/reports' },
  { pattern: '/reports/branches', label: 'تقرير الفروع', parent: '/reports' },

  { pattern: '/customers', label: 'العملاء' },
  { pattern: '/customers/:id', label: 'تفاصيل العميل', parent: '/customers', entity: true },
  // Enterprise sections live under «العملاء» (same grouping as the existing sub-tabs)
  { pattern: '/employees', label: 'الموظفين', parent: '/customers', section: '/customers' },
  { pattern: '/employees/:id', label: 'تفاصيل الموظف', parent: '/employees', section: '/customers', entity: true },
  { pattern: '/branches', label: 'الفروع', parent: '/customers', section: '/customers' },
  { pattern: '/branches/:id', label: 'تفاصيل الفرع', parent: '/branches', section: '/customers', entity: true },
  { pattern: '/payroll', label: 'الرواتب', parent: '/customers', section: '/customers' },
  { pattern: '/payroll/:id', label: 'تفاصيل الدفعة', parent: '/payroll', section: '/customers', entity: true },
  { pattern: '/developers', label: 'المطورين', parent: '/customers', section: '/customers' },

  { pattern: '/settings', label: 'الإعدادات' },
  { pattern: '/reminders', label: 'التذكيرات' },
  { pattern: '/categories', label: 'التصنيفات' },
  { pattern: '/activity', label: 'سجل النشاط' },
];

export interface ResolvedRoute {
  meta: RouteMeta;
  params: Record<string, string | undefined>;
  href: string;
}

export function findRoute(pathname: string): ResolvedRoute | null {
  for (const meta of routes) {
    const match = matchPath({ path: meta.pattern, end: true }, pathname);
    if (match) return { meta, params: match.params, href: match.pathname };
  }
  return null;
}

const byPattern = new Map(routes.map((r) => [r.pattern, r]));

/** Root-to-current trail for a pathname; empty for unknown routes. */
export function getTrail(pathname: string): ResolvedRoute[] {
  const current = findRoute(pathname);
  if (!current) return [];
  const trail: ResolvedRoute[] = [current];
  let meta = current.meta;
  while (meta.parent) {
    const parent = byPattern.get(meta.parent);
    if (!parent) break;
    let href: string;
    try {
      href = generatePath(parent.pattern, current.params as Record<string, string>);
    } catch {
      break;
    }
    trail.unshift({ meta: parent, params: current.params, href });
    meta = parent;
  }
  return trail;
}

/** Sidebar path that should look active for a pathname (handles the «العملاء» group). */
export function getSection(pathname: string): string | null {
  const current = findRoute(pathname);
  if (!current) return null;
  if (current.meta.section) return current.meta.section;
  const first = '/' + (pathname.split('/').filter(Boolean)[0] ?? '');
  return first;
}
