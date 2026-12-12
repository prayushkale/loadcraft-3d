import { useEffect, useState } from 'react';
import { useCheckoutClaim } from './components/useCheckoutClaim';
import AboutGuidesPage from './pages/AboutGuidesPage';
import CreditsPage from './pages/CreditsPage';
import PricingPage from './pages/PricingPage';
import SeoCalculatorPage from './pages/SeoCalculatorPage';
import StudioPage from './pages/StudioPage';
import WarehouseViewerPage from './pages/WarehouseViewerPage';

const seoPaths = new Set([
  '/containers/20ft-container-load-calculator',
  '/containers/40ft-hc-container-load-calculator',
  '/trucks/32ft-sxl-mxl-load-calculator',
  '/tyre-truck-loading-calculator',
]);

function useLocation() {
  const [href, setHref] = useState(() => window.location.href);

  useEffect(() => {
    const updateLocation = () => setHref(window.location.href);
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;

      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute('target') ||
        anchor.hasAttribute('download')) return;

      if (anchor.origin !== window.location.origin ||
        anchor.protocol !== window.location.protocol) return;

      if (anchor.pathname === window.location.pathname &&
        anchor.search === window.location.search && anchor.hash &&
        !/(?:^#|&)plan=/.test(anchor.hash)) return;

      event.preventDefault();
      if (anchor.href === window.location.href) return;
      window.history.pushState(null, '', anchor.href);
      updateLocation();
      window.scrollTo(0, 0);
    };

    document.addEventListener('click', onClick);
    window.addEventListener('popstate', updateLocation);
    window.addEventListener('hashchange', updateLocation);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('popstate', updateLocation);
      window.removeEventListener('hashchange', updateLocation);
    };
  }, []);

  return new URL(href);
}

export default function App() {
  useCheckoutClaim();
  const location = useLocation();
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const viewerMatch = /^\/view\/([^/]+)$/.exec(path);
  const slug = viewerMatch?.[1];
  const isStudio = !slug && path !== '/pricing' && path !== '/about' && path !== '/credits' && !seoPaths.has(path);

  useEffect(() => {
    if (!slug && !isStudio) return;
    document.querySelector('link[rel="canonical"]')?.remove();
    document.title = slug
      ? 'Warehouse Loading Plan | LoadCraft 3D'
      : 'LoadCraft 3D — Free Open-Source 3D Container, Truck & Tyre Load Planner';
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) {
      description.content = slug
        ? 'Follow a shared 3D cargo loading plan with step-by-step instructions, a checklist, and a downloadable PDF.'
        : 'Free, MIT open-source 3D container, truck, and tyre load planner with realistic 3D trucks, live tire & axle load overlays, and warehouse PDF export.';
    }
  }, [slug, isStudio]);

  if (path === '/about') return <AboutGuidesPage />;
  if (path === '/credits') return <CreditsPage />;
  if (path === '/pricing') return <PricingPage />;
  if (slug) {
    const hash = slug === 'local' ? location.hash : '';
    return <WarehouseViewerPage key={slug + hash} slug={slug} hash={hash} />;
  }
  if (seoPaths.has(path)) return <SeoCalculatorPage key={path} routePath={path} />;
  return <StudioPage preset={location.searchParams.get('preset')} hash={location.hash} />;
}
