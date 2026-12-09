'use client';

import { useState } from 'react';
import { usePilot } from '@/lib/readings/pilot';
import { astrologerBySlug, READING_TERMS } from '@/config/readings';
import { formatUSD } from '@/lib/commerce/format';
import AstrologerPortrait from './AstrologerPortrait';
import './readings.css';

// Prototype: after the order, offer the reading to anyone who skipped it,
// or confirm it to anyone who added it. Shown only with the prototype on.
// `force` shows it with the prototype off; `skipped` shows the offer even
// when a reading is in the bag (for the preview page).
export default function ReadingUpsell({ force = false, skipped = false }: { force?: boolean; skipped?: boolean }) {
  const { on: pilotOn, chosen, lead } = usePilot();
  const on = pilotOn || force;
  const [asked, setAsked] = useState(false);
  if (!on) return null;
  const picked = chosen && !skipped ? astrologerBySlug(chosen.slug) : null;

  if (picked) {
    return (
      <div className="rd-after">
        <AstrologerPortrait astrologer={picked} size={48} />
        <div className="rd-after-body">
          <p className="rd-after-title">{picked.name} has your reading</p>
          <p className="rd-after-text">{picked.first} starts once your order is confirmed. {READING_TERMS.includes[2]}.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rd-after">
      <AstrologerPortrait astrologer={lead} size={48} />
      <div className="rd-after-body">
        <p className="rd-after-title">Have your lines read</p>
        <p className="rd-after-text">
          {lead.name} can write you a reading of every line in the pendant you just ordered. {READING_TERMS.includes[2]}.
        </p>
        {asked ? (
          <p className="rd-after-note">Prototype: here a short checkout for the reading would open. Nothing was charged.</p>
        ) : (
          <button type="button" className="shop-btn rd-after-btn" onClick={() => setAsked(true)}>
            Add {lead.first}’s reading · {formatUSD(lead.priceCents)}
          </button>
        )}
      </div>
    </div>
  );
}
