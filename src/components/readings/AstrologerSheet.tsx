'use client';

import { useEffect, useRef } from 'react';
import { READING_TERMS, type Astrologer } from '@/config/readings';
import { formatUSD } from '@/lib/commerce/format';
import AstrologerPortrait from './AstrologerPortrait';
import SampleReading from './SampleReading';
import './readings.css';

// A side sheet (a bottom sheet on phones) about one astrologer: portrait,
// who they are, what the reading is, a sample, and the one action.
export default function AstrologerSheet({ astrologer, open, added, onAdd, onClose }: {
  astrologer: Astrologer;
  open: boolean;
  added: boolean;
  onAdd: () => void;
  onClose: () => void;
}) {
  const a = astrologer;
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [open, onClose]);

  return (
    <div className={`rd-sheet-wrap${open ? ' open' : ''}`} aria-hidden={!open} inert={!open}>
      <div className="rd-scrim" onClick={onClose} />
      <aside className="rd-sheet" role="dialog" aria-modal="true" aria-label={`About ${a.name}`}>
        <button ref={closeRef} type="button" className="rd-close" onClick={onClose} aria-label="Close">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </button>
        <div className="rd-sheet-scroll">
          <AstrologerPortrait astrologer={a} variant="tile" />
          <header className="rd-sheet-head">
            <p className="rd-eyebrow">Astrologer <span className="rd-chip rd-chip-inline">Placeholder</span></p>
            <h2 className="rd-sheet-name">{a.name}</h2>
            <p className="rd-sheet-style">{a.style}</p>
          </header>
          <div className="rd-sheet-bio">
            {a.bio.map((p) => <p key={p}>{p}</p>)}
          </div>
          <section className="rd-sheet-sec">
            <h3>{READING_TERMS.title}</h3>
            <ul className="rd-includes">
              {READING_TERMS.includes.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </section>
          <section className="rd-sheet-sec">
            <h3>A sample</h3>
            <SampleReading astrologer={a} />
          </section>
          <p className="rd-fine">
            With Constelier through {a.collab.until}, for {a.collab.slots} readings. {READING_TERMS.privacy}
          </p>
        </div>
        <div className="rd-sheet-foot">
          <button type="button" className="rd-btn" onClick={() => { onAdd(); onClose(); }}>
            {added ? `${a.first}’s reading is added` : `Add ${a.first}’s reading · ${formatUSD(a.priceCents)}`}
          </button>
        </div>
      </aside>
    </div>
  );
}
