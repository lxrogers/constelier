'use client';

import { useRef } from 'react';
import { usePlayInView } from '@/hooks/usePlayInView';
import { MAKER_FILM } from '../content';

// The silent bench film. Nothing is downloaded but the poster until the
// section is near the screen; phones get the smaller files.
export default function MakerFilm() {
  const ref = useRef<HTMLVideoElement>(null);
  usePlayInView(ref);
  return (
    <div className="halo-craft-film">
      <video ref={ref} muted loop playsInline preload="none" poster={MAKER_FILM.poster} aria-label={MAKER_FILM.label}>
        {MAKER_FILM.sources.map((s) => <source key={s.src} {...s} />)}
      </video>
    </div>
  );
}
