import { useState, ReactNode } from 'react';
import { useLocation } from 'react-router';
import Sidebar from './Sidebar';
import Header from './Header';
import FloatingNavBar from './ui/FloatingNavBar';
import type { IconName } from './ui/Icon';
import { BreadcrumbProvider } from '../navigation/BreadcrumbContext';

interface MainLayoutProps {
  children: ReactNode;
  title?: string;
}

const bottomTabs: Array<{ label: string; icon: IconName; path: string }> = [
  { label: 'الرئيسية', icon: 'home', path: '/' },
  { label: 'POS', icon: 'credit_card', path: '/pos' },
  { label: 'المحفظة', icon: 'wallet', path: '/wallet' },
  { label: 'الفواتير', icon: 'description', path: '/invoices' },
];

export default function MainLayout({ children, title }: MainLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  return (
    <BreadcrumbProvider>
    <div className="min-h-screen bg-background flex">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <Header onMenuClick={() => setSidebarOpen(true)} />

        {/* Bottom padding clears the floating nav bar (58px bar + 12px margin + safe area) on mobile */}
        <main className="flex-1 px-[var(--np-space-screen-x)] py-[var(--np-space-screen-y)] pb-[calc(var(--np-nav-bar)+2rem+env(safe-area-inset-bottom))] lg:pb-[var(--np-space-screen-y)]">
          {title && (
            <div className="mb-6">
              <h1 className="type-headline-large text-on-surface">{title}</h1>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile floating nav bar */}
      <FloatingNavBar
        items={bottomTabs.map((tab) => ({ ...tab, active: isActive(tab.path) }))}
        onMore={() => setSidebarOpen(true)}
      />
    </div>
    </BreadcrumbProvider>
  );
}
