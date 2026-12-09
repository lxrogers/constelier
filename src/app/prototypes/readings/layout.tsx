import type { Metadata } from 'next';
import ShopNav from '@/components/ShopNav';
import '../../bag/bag.css';
import './readings-hub.css';

export const metadata: Metadata = { title: 'Readings · CONSTELIER prototype', robots: { index: false, follow: false } };

export default function ReadingsPrototypeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="theme-root theme-paper shop-shell">
      <ShopNav />
      {children}
    </div>
  );
}
