'use client';

import { useEffect } from 'react';
import { pilot } from '@/lib/readings/pilot';

// Remembers which astrologer sent this visitor, so their reading leads on
// the pendant page later (and switches the readings prototype on).
export default function Arrive({ slug }: { slug: string }) {
  useEffect(() => { pilot.arrive(slug); }, [slug]);
  return null;
}
