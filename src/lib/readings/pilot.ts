'use client';

// The readings prototype's state, kept in this browser's localStorage:
//  - mode: off (visitors), featured (one astrologer) or choice (three)
//  - ref: the astrologer whose co-branded page brought this visitor here
//  - chosen: the reading picked on a pendant page, shown in the bag
// Nothing here reaches checkout.

import { useSyncExternalStore } from 'react';
import { FEATURED_SLUG, astrologerBySlug, type Astrologer } from '@/config/readings';

export type PilotMode = 'off' | 'featured' | 'choice';
export interface ChosenReading { slug: string; offerId: string }
interface PilotState { mode: PilotMode; ref: string | null; chosen: ChosenReading | null }

const KEY = 'constelier-readings-pilot-v1';
const OFF: PilotState = { mode: 'off', ref: null, chosen: null };
const listeners = new Set<() => void>();
let cache: PilotState | null = null;

function read(): PilotState {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    cache = parsed && typeof parsed === 'object' ? { ...OFF, ...parsed } : OFF;
  } catch {
    cache = OFF;
  }
  return cache!;
}

function write(next: PilotState) {
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* keep it for this tab */ }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cache = null; listener(); } };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(listener); window.removeEventListener('storage', onStorage); };
}

export const pilot = {
  setMode(mode: PilotMode) { write({ ...read(), mode }); },
  // Landing on a co-branded page turns the prototype on and remembers who sent them.
  arrive(slug: string) {
    const s = read();
    write({ ...s, mode: s.mode === 'off' ? 'featured' : s.mode, ref: slug });
  },
  choose(chosen: ChosenReading | null) { write({ ...read(), chosen }); },
  reset() { write(OFF); },
};

export function usePilot() {
  const state = useSyncExternalStore(subscribe, read, () => OFF);
  const on = state.mode !== 'off';
  // Who leads on the pendant page: the referring astrologer, else the featured one.
  const lead: Astrologer = astrologerBySlug(state.ref) ?? astrologerBySlug(FEATURED_SLUG)!;
  return { ...state, on, lead };
}
