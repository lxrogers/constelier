'use client';

import { usePilot, pilot } from '@/lib/readings/pilot';
import { astrologerBySlug } from '@/config/readings';
import { formatUSD } from '@/lib/commerce/format';
import AstrologerPortrait from '@/components/readings/AstrologerPortrait';

// Prototype: the reading picked on a pendant page, as its own line in the
// bag. It is not sent to checkout.
export default function ReadingBagRow({ offerIds }: { offerIds: string[] }) {
  const { on, chosen } = usePilot();
  const a = on && chosen && offerIds.includes(chosen.offerId) ? astrologerBySlug(chosen.slug) : null;
  if (!a) return null;
  return (
    <li className="bag-item">
      <div className="bag-thumb bag-thumb-reading"><AstrologerPortrait astrologer={a} size={44} /></div>
      <div className="bag-item-body">
        <div className="bag-item-head">
          <span className="bag-item-title">Reading by {a.name}</span>
          <span className="bag-item-price">{formatUSD(a.priceCents)}</span>
        </div>
        <span className="bag-item-sub">Every line in your pendant · Prototype: not charged at checkout</span>
        <div className="bag-item-actions">
          <button className="bag-text-btn" onClick={() => pilot.choose(null)}>Remove</button>
        </div>
      </div>
    </li>
  );
}
