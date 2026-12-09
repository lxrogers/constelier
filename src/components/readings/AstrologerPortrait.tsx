import Image from 'next/image';
import type { Astrologer } from '@/config/readings';
import './readings.css';

// An astrologer's portrait: a round disc for rows, a tall tile for sheets and
// their page. Stand-in: a monogram on warm paper until portraitSrc is set.
export default function AstrologerPortrait({ astrologer, variant = 'disc', size = 40, priority }: {
  astrologer: Astrologer; variant?: 'disc' | 'tile'; size?: number; priority?: boolean;
}) {
  const a = astrologer;
  const style = variant === 'disc' ? { width: size, height: size, fontSize: Math.round(size * 0.46) } : undefined;
  return (
    <span className={`rd-portrait rd-portrait-${variant}`} style={style}>
      {a.portraitSrc ? (
        <Image src={a.portraitSrc} alt={a.name} fill sizes={variant === 'disc' ? `${size}px` : '(max-width: 860px) 100vw, 480px'} priority={priority} />
      ) : (
        <>
          <span className="rd-portrait-initial" aria-hidden="true">{a.initial}</span>
          {variant === 'tile' && <span className="rd-chip">Stand-in portrait</span>}
        </>
      )}
    </span>
  );
}
