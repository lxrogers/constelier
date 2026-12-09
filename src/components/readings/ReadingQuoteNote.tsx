'use client';

import { usePilot } from '@/lib/readings/pilot';
import { astrologerBySlug } from '@/config/readings';
import AstrologerPortrait from './AstrologerPortrait';
import './readings.css';

// Prototype: on the quote step, a quiet line for visitors an astrologer sent,
// so the reading they came for isn't lost on the way. No panel of its own:
// it sits inside the configurator's card.
export default function ReadingQuoteNote() {
  const { on, ref } = usePilot();
  const a = on ? astrologerBySlug(ref) : null;
  if (!a) return null;
  return (
    <p className="rd-quote-note">
      <AstrologerPortrait astrologer={a} size={28} />
      <span>{a.first}’s reading of your lines can be added on your pendant page, once your quote comes.</span>
    </p>
  );
}
