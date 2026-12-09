import type { Astrologer } from '@/config/readings';
import './readings.css';

// One line from a sample reading, set like a page from it.
export default function SampleReading({ astrologer, large }: { astrologer: Astrologer; large?: boolean }) {
  const s = astrologer.sample;
  return (
    <figure className={`rd-sample${large ? ' rd-sample-lg' : ''}`}>
      <p className="rd-sample-aspect"><span aria-hidden="true">{s.glyph}</span>{s.aspect}</p>
      <blockquote>
        {s.paragraphs.map((p) => <p key={p}>{p}</p>)}
      </blockquote>
      <figcaption>{astrologer.name}, from a sample chart</figcaption>
    </figure>
  );
}
