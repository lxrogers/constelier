import { Wordmark } from '@/components/Logo';
import BagLink from '@/components/BagLink';
import ThemeToggle from '@/components/ThemeToggle';
import DesignLink from './DesignLink';

// A plain full-width bar that stays pinned to the top of the page.
export default function HaloHeader({ homeHref = '#top' }: { homeHref?: string } = {}) {
  return (
    <header className="halo-nav">
      <a href={homeHref} className="halo-home" aria-label="Constelier home"><Wordmark /></a>
      <div className="halo-nav-end">
        <ThemeToggle />
        <BagLink />
        <DesignLink className="btn halo-nav-cta">Design yours</DesignLink>
      </div>
    </header>
  );
}
