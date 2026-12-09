'use client';

import Link from 'next/link';
import { pilot, usePilot, type PilotMode } from '@/lib/readings/pilot';
import { ASTROLOGERS } from '@/config/readings';

const MODES: { id: PilotMode; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'featured', label: 'One astrologer' },
  { id: 'choice', label: 'Three to choose from' },
];

// The way into the readings prototype: switch it on for this browser and
// open each place it shows up. Visitors never see it.
export default function ReadingsHub() {
  const { mode, ref, chosen, lead } = usePilot();
  return (
    <main className="shop-page">
      <div className="shop-card rh">
        <h1 className="shop-title">Astrologer readings · prototype</h1>
        <p className="rh-text">
          Switches the reading add-on on for this browser only. The astrologers are placeholders, and nothing is charged.
        </p>

        <div className="rh-modes" role="radiogroup" aria-label="Readings in this browser">
          {MODES.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={mode === m.id}
              className={`rh-mode${mode === m.id ? ' on' : ''}`} onClick={() => pilot.setMode(m.id)}>
              {m.label}
            </button>
          ))}
        </div>

        <ol className="rh-list">
          <li>
            <Link href="/pendant/sample">Pendant page</Link>
            <span>The reading as an option under metal and size, with a sheet about the astrologer and a sample.</span>
          </li>
          <li>
            <Link href={`/with/${lead.slug}`}>Co-branded page</Link>
            <span>
              A page an astrologer shares with their audience. Arriving here makes them the lead on the pendant page.
              Others: {ASTROLOGERS.filter((a) => a.slug !== lead.slug).map((a, i) => (
                <span key={a.slug}>{i ? ', ' : ''}<Link href={`/with/${a.slug}`}>{a.name}</Link></span>
              ))}.
            </span>
          </li>
          <li>
            <Link href="/bag">Bag</Link>
            <span>The reading as its own line beside the pendant, after Add to bag.</span>
          </li>
          <li>
            <Link href="/prototypes/readings/after-order">After the order</Link>
            <span>A reading offered on the order confirmation to anyone who skipped it.</span>
          </li>
        </ol>

        <p className="rh-state">
          Lead astrologer: {lead.name}{ref ? ' (from their page)' : ''} · Reading in bag: {chosen ? chosen.slug : 'none'} ·{' '}
          <button type="button" className="bag-text-btn" onClick={() => pilot.reset()}>Reset</button>
        </p>
      </div>
    </main>
  );
}
