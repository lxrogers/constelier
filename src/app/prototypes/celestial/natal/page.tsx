'use client';

import { useRef, useState } from 'react';
import RingStage, { type RingStageHandle } from '../../big3-ring/components/RingStage';
import BirthFields from '../../big3-ring/components/BirthFields';
import Big3Summary from '../../big3-ring/components/Big3Summary';
import { DEFAULT_DESIGN } from '../../big3-ring/constants';
import { useBig3 } from '../../big3-ring/useBig3';
import { useSavedSetup } from '../../big3-ring/useSavedSetup';
import '../../big3-ring/big3-ring.css';
import './natal.css';

const design = { ...DEFAULT_DESIGN, celestial: true, sun: 'open', moon: 'crescent', width: 1.6, thickness: 1.6, tiltDeg: 67, tiltDir: 0 };

export default function NatalCelestialRing() {
  const { birth, ready, setBirth } = useSavedSetup();
  const { big3, error } = useBig3(ready ? birth : null);
  const stage = useRef<RingStageHandle>(null);
  const [wheel, setWheel] = useState(false);
  return <div className="b3-page celestial-natal">
    <aside className="b3-controls">
      <h1>Natal celestial ring</h1>
      <p className="b3-hint">The gold bead marks your Ascendant. Your Sun and Moon take their places around the band, with a little room between close settings.</p>
      <h3>Birth details</h3>
      <BirthFields value={birth} onChange={setBirth} />
      {error && <p role="alert">{error}</p>}
      <Big3Summary big3={big3} />
      <div className="b3-toggles"><label><input type="checkbox" checked={wheel} onChange={e => setWheel(e.target.checked)} /> Show chart overlay</label></div>
      <button className="b3-replay" onClick={() => stage.current?.replay()}>Replay movement</button>
      <p className="b3-hint">Drag to orbit · Scroll to zoom</p>
    </aside>
    <main className="b3-main"><RingStage ref={stage} big3={big3} design={design} mode="always-3d" showWheel={wheel} showLabels={wheel} /></main>
  </div>;
}
