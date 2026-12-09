'use client';

import { useState } from 'react';
import { ASTROLOGERS, type Astrologer } from '@/config/readings';
import { formatUSD } from '@/lib/commerce/format';
import AstrologerPortrait from '@/components/readings/AstrologerPortrait';
import AstrologerSheet from '@/components/readings/AstrologerSheet';

// Prototype: an optional reading under metal and size. "featured" offers one
// astrologer (the one whose page sent this visitor, or the featured one);
// "choice" offers three. Either way the pendant alone stays the default.
export default function ReadingPicker({ mode, lead, selected, onSelect }: {
  mode: 'featured' | 'choice';
  lead: Astrologer;
  selected: string | null;
  onSelect: (slug: string | null) => void;
}) {
  const [sheet, setSheet] = useState<Astrologer | null>(null);
  const [lastSheet, setLastSheet] = useState<Astrologer>(lead);
  const list = mode === 'choice' ? [lead, ...ASTROLOGERS.filter((a) => a.slug !== lead.slug)] : [lead];
  const chosen = list.find((a) => a.slug === selected) ?? null;
  const open = (a: Astrologer) => { setLastSheet(a); setSheet(a); };

  return (
    <fieldset className="pdp-option pdp-reading">
      <legend>Reading <span>{chosen ? `By ${chosen.name}` : 'Optional'}</span></legend>
      <div className="pdp-sizes" role="radiogroup" aria-label="Reading">
        <button
          type="button" role="radio" aria-checked={!chosen}
          className={`pdp-size${!chosen ? ' on' : ''}`}
          onClick={() => onSelect(null)}
        >
          <span className="pdp-size-disc" aria-hidden="true"><span style={{ width: 22 }} /></span>
          <span className="pdp-size-text">
            <span className="pdp-size-mm">Just the pendant</span>
            <span className="pdp-size-blurb">With its card of what each line means</span>
          </span>
        </button>
        {list.map((a) => {
          const on = chosen?.slug === a.slug;
          return (
            <div key={a.slug} className={`pdp-reading-row${mode === 'choice' ? ' has-about' : ''}`}>
              <button
                type="button" role="radio" aria-checked={on}
                className={`pdp-size${on ? ' on' : ''}`}
                onClick={() => onSelect(a.slug)}
              >
                <span className="pdp-size-disc" aria-hidden="true"><AstrologerPortrait astrologer={a} size={34} /></span>
                <span className="pdp-size-text">
                  <span className="pdp-size-mm">
                    {mode === 'choice' ? a.name : `Read by ${a.name}`}
                    <span className="pdp-reading-price">+{formatUSD(a.priceCents)}</span>
                  </span>
                  <span className="pdp-size-blurb">{mode === 'choice' ? a.style : 'Each line in your pendant, read for you by hand'}</span>
                </span>
              </button>
              {mode === 'choice' && (
                <button type="button" className="pdp-reading-about" onClick={() => open(a)} aria-label={`About ${a.name} and a sample reading`}>
                  Sample
                </button>
              )}
            </div>
          );
        })}
      </div>
      {mode === 'featured' ? (
        <p className="pdp-reading-more">
          <button type="button" className="rd-text-btn" onClick={() => open(lead)}>Meet {lead.first} and read a sample</button>
          <span>With Constelier through {lead.collab.until}</span>
        </p>
      ) : (
        <p className="pdp-reading-more"><span>Three astrologers, with Constelier through {lead.collab.until}</span></p>
      )}
      <AstrologerSheet
        astrologer={sheet ?? lastSheet}
        open={!!sheet}
        added={selected === (sheet ?? lastSheet).slug}
        onAdd={() => onSelect((sheet ?? lastSheet).slug)}
        onClose={() => setSheet(null)}
      />
    </fieldset>
  );
}
