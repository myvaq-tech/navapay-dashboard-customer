import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';

interface BreadcrumbState {
  /** Entity name for the current detail route (invoice number, customer name, ...). */
  entityLabel: { path: string; label: string } | null;
  setEntityLabel: (value: { path: string; label: string } | null) => void;
}

const BreadcrumbContext = createContext<BreadcrumbState | null>(null);

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [entityLabel, setEntityLabel] = useState<BreadcrumbState['entityLabel']>(null);
  return (
    <BreadcrumbContext.Provider value={{ entityLabel, setEntityLabel }}>
      {children}
    </BreadcrumbContext.Provider>
  );
}

/**
 * Detail pages report the name of the entity they already loaded so the breadcrumb can show it.
 * Display only: it never triggers a request. Pass `null`/empty while loading.
 */
export function useBreadcrumbLabel(label: string | null | undefined) {
  const ctx = useContext(BreadcrumbContext);
  const { pathname } = useLocation();
  const setEntityLabel = ctx?.setEntityLabel;

  useEffect(() => {
    if (!setEntityLabel) return;
    setEntityLabel(label ? { path: pathname, label } : null);
    return () => setEntityLabel(null);
  }, [setEntityLabel, label, pathname]);
}

/** Entity label for a given resolved path, if the page reported one. */
export function useEntityLabel(): BreadcrumbState['entityLabel'] {
  return useContext(BreadcrumbContext)?.entityLabel ?? null;
}
