import ShopNav from '@/components/ShopNav';

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="theme-root theme-paper shop-shell">
      <ShopNav />
      {children}
    </div>
  );
}
