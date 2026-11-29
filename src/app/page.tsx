import Image from 'next/image';
import type { Metadata } from 'next';
import InView from '@/components/InView';
import { ASPECT_TYPES, READING_ORDER } from '@/lib/reading';
import HaloHeader from './halo/components/HaloHeader';
import HaloFooter from './halo/components/HaloFooter';
import MakerFilm from './halo/components/MakerFilm';
import DesignLink from './halo/components/DesignLink';
import FontBar from './halo/components/FontBar';
import HeroFilm from './halo/hero/HeroFilm';
import SkyCharts from './halo/skies/SkyCharts';
import { CLOSING_IMAGE } from './halo/content';
import './halo/halo.css';

export const metadata: Metadata = { title: 'CONSTELIER · Your sky, cast in gold' };

// The homepage (its parts live in ./halo): warm and soft. Cream page, light
// serif headlines, a pinned nav, a hero that films a chart becoming a pendant,
// the bench film, charts that turn into their pendants, and a dark footer.
export default function Home() {
  return (
    <div className="halo" id="top">
      {process.env.NODE_ENV === 'development' && <FontBar />}
      <HaloHeader />

      <main>
        <HeroFilm />

        <InView as="section" className="halo-sec halo-how">
          <div id="how" className="halo-anchor" />
          <div className="halo-craft rise">
            <MakerFilm />
            <div className="halo-craft-copy">
              <h2 className="halo-h2">Handcrafted in Brooklyn, New York</h2>
              <p className="halo-lede">
                I map your planets, draw every aspect between them as a line, and make the result by hand. Each piece is cast to order, then finished and polished at the bench.
              </p>
            </div>
          </div>
        </InView>

        <InView as="section" className="halo-sec">
          <div id="skies" className="halo-anchor" />
          <div className="halo-intro">
            <h2 className="halo-h2 rise">No two are alike</h2>
            <p className="halo-lede rise" style={{ ['--i' as string]: 1 }}>Because no two skies are. Each of these is a real minute, somewhere.</p>
          </div>
          <SkyCharts />
        </InView>

        <InView as="section" className="halo-sec">
          <div id="reading" className="halo-anchor" />
          <div className="halo-intro">
            <h2 className="halo-h2 rise">Every line says something</h2>
            <p className="halo-lede rise" style={{ ['--i' as string]: 1 }}>Four kinds of aspect, four kinds of line. Yours are read to you one by one.</p>
          </div>
          <ul className="halo-types">
            {READING_ORDER.map((k, i) => {
              const t = ASPECT_TYPES[k];
              return (
                <li key={k} className="rise" style={{ ['--i' as string]: i + 1 }}>
                  <span className="halo-eyebrow">{t.epithet}</span>
                  <p className="halo-type-quote">{t.intro.split('. ')[0]}.</p>
                  <p className="halo-type-name"><span aria-hidden="true">{t.glyph}</span>{t.name}</p>
                </li>
              );
            })}
          </ul>
        </InView>

        <InView as="section" className="halo-sec">
          <div className="halo-closing rise">
            <Image src={CLOSING_IMAGE.src} alt={CLOSING_IMAGE.alt} fill sizes="100vw" />
            <div className="halo-closing-copy">
              <span className="halo-chip">{CLOSING_IMAGE.caption}</span>
              <h2 className="halo-h2">Your sky is waiting</h2>
              <DesignLink className="btn halo-btn-light">Design yours</DesignLink>
            </div>
          </div>
        </InView>
      </main>

      <HaloFooter />
    </div>
  );
}
