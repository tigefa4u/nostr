import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import MuiLink from '@mui/material/Link';
import type { LinkProps } from '@mui/material/Link';

interface RouterValue {
  path: string;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterValue | null>(null);

function currentPath(): string {
  return `${window.location.pathname}${window.location.search}`;
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(currentPath);

  useEffect(() => {
    const onPop = () => setPath(currentPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const next = to.startsWith('/') ? to : `/${to}`;
    if (next === currentPath()) return;
    if (options?.replace) window.history.replaceState({}, '', next);
    else window.history.pushState({}, '', next);
    setPath(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const value = useMemo(() => ({ path, navigate }), [path, navigate]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const value = useContext(RouterContext);
  if (!value) throw new Error('useRouter harus dipakai di dalam RouterProvider');
  return value;
}

export function useQueryParam(name: string): string {
  const { path } = useRouter();
  const search = path.includes('?') ? path.slice(path.indexOf('?')) : '';
  return new URLSearchParams(search).get(name) ?? '';
}

interface LinkPropsMui extends Omit<LinkProps, 'href'> {
  to: string;
  children: ReactNode;
}

/** Tautan internal SPA: memakai pushState, bukan muat ulang halaman. */
export function Link({ to, children, onClick, ...rest }: LinkPropsMui) {
  const { navigate } = useRouter();
  return (
    <MuiLink
      href={to}
      underline="none"
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </MuiLink>
  );
}
