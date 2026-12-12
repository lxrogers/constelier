'use client';
import { useState } from 'react';
import { drawTicker } from './ticker-draw';
import { type TickerSettings, tickerFrames } from './ticker-settings';

export interface ExportState { busy: boolean; done: number; total: number; file?: string; bytes?: number; error?: string }

const NAME = 'birth-ticker';
const BLUR_SAMPLES = 8;

// Draws every frame at full size and hands them to /api/lab/ticker, which
// joins them into a transparent movie.
export function useTickerExport() {
  const [state, setState] = useState<ExportState>({ busy: false, done: 0, total: 0 });

  async function run(s: TickerSettings, family: string) {
    const total = tickerFrames(s);
    setState({ busy: true, done: 0, total });
    try {
      const post = async (query: string, body?: BodyInit) => {
        const res = await fetch('/api/lab/ticker?' + query, { method: 'POST', body });
        const answer = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(answer.error || `The export service answered ${res.status}.`);
        return answer;
      };
      await post('start=1');
      const canvas = document.createElement('canvas');
      canvas.width = s.width; canvas.height = s.height;
      const ctx = canvas.getContext('2d');
      for (let f = 0; f < total; f++) {
        drawTicker(ctx, s, f / s.fps, family, BLUR_SAMPLES);
        const png = await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b), 'image/png'));
        await post('frame=' + f, png);
        setState({ busy: true, done: f + 1, total });
      }
      const made = await post(`finish=${NAME}&fps=${s.fps}`);
      setState({ busy: false, done: total, total, file: made.file, bytes: made.bytes });
    } catch (err) {
      setState({ busy: false, done: 0, total, error: String((err as Error)?.message || err) });
    }
  }

  return { state, run, downloadUrl: `/api/lab/ticker?file=${NAME}` };
}
