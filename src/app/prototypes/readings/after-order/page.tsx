import Link from 'next/link';
import ReadingUpsell from '@/components/readings/ReadingUpsell';
import LegalLinks from '@/components/LegalLinks';
import { SHIP_WITHIN_TEXT } from '@/lib/commerce/shop-terms';

// A stand-in for the order confirmation (/order/success needs a real
// checkout), to show the reading offered after the order. Sample figures.
export default function AfterOrderPreview() {
  return (
    <main className="shop-page">
      <div className="shop-card">
        <h1 className="shop-title">Thank you, your order is in</h1>
        <p className="order-label">Order CN-1042 · sample</p>
        <p className="order-lead">
          We’ve emailed a receipt to you. Your pendant will be cast to order and ships within {SHIP_WITHIN_TEXT}.
        </p>
        <div className="bag-summary">
          <div className="bag-row"><span>Aspect Pendant · 14k gold · 17 mm</span><span>$690.00</span></div>
          <div className="bag-row bag-row-muted"><span>Shipping</span><span>Free</span></div>
          <div className="bag-row bag-row-muted"><span>Tax</span><span>$61.24</span></div>
          <div className="bag-row bag-row-total"><span>Total</span><span>$751.24</span></div>
        </div>

        <ReadingUpsell force skipped />

        <Link href="/prototypes/readings" className="shop-btn">Back to the prototypes</Link>
        <LegalLinks />
      </div>
    </main>
  );
}
