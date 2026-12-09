import Image from 'next/image';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import InView from '@/components/InView';
import { BRAND } from '@/components/Logo';
import { ASTROLOGERS, READING_TERMS, astrologerBySlug } from '@/config/readings';
import { formatUSD } from '@/lib/commerce/format';
import AstrologerPortrait from '@/components/readings/AstrologerPortrait';
import SampleReading from '@/components/readings/SampleReading';
import HaloHeader from '../../halo/components/HaloHeader';
import HaloFooter from '../../halo/components/HaloFooter';
import DesignLink from '../../halo/components/DesignLink';
import { CLOSING_IMAGE } from '../../halo/content';
import Arrive from './Arrive';
import '../../halo/halo.css';
import './with.css';

// Prototype: a co-branded page an astrologer can share with their audience.
// The astrologers are placeholders (config/readings.ts).
export function generateStaticParams() {
  return ASTROLOGERS.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = astrologerBySlug((await params).slug);
  return {
    title: a ? `${BRAND} with ${a.name}` : BRAND,
    robots: { index: false, follow: false },
  };
}

export default async function WithAstrologer({ params }: { params: Promise<{ slug: string }> }) {
  const a = astrologerBySlug((await params).slug);
  if (!a) notFound();

  return (
    <div className="halo with" id="top">
      <Arrive slug={a.slug} />
      <HaloHeader homeHref="/" />

      <main>
        <InView as="section" className="with-hero">
          <div className="with-hero-media rise">
            <Image src="/renders/photo/studio-soft_sydney-2010.jpg" alt="A gold pendant in soft studio light" fill priority sizes="(max-width: 860px) 100vw, 55vw" />
          </div>
          <div className="with-hero-copy">
            <p className="with-lockup rise">
              <span>{BRAND}</span>
              <span className="with-lockup-with">with</span>
              <span>{a.name.toUpperCase()}</span>
            </p>
            <h1 className="halo-h1 rise" style={{ ['--i' as string]: 1 }}>Your sky in gold, read by {a.first}</h1>
            <p className="halo-lede rise" style={{ ['--i' as string]: 2 }}>
              Design a pendant from the aspects in your birth chart. {a.first} will write you a reading of every line in it.
            </p>
            <div className="with-cta rise" style={{ ['--i' as string]: 3 }}>
              <DesignLink className="btn">Design yours</DesignLink>
              <span className="with-cta-note">{a.collab.slots} readings, through {a.collab.until}</span>
            </div>
          </div>
        </InView>

        <InView as="section" className="halo-sec">
          <div className="with-note">
            <div className="with-note-portrait rise"><AstrologerPortrait astrologer={a} variant="tile" /></div>
            <figure className="with-note-copy">
              <blockquote className="halo-h2 rise" style={{ ['--i' as string]: 1 }}>“{a.note}”</blockquote>
              <figcaption className="rise" style={{ ['--i' as string]: 2 }}>
                <span className="with-note-name">{a.name}</span>
                <span className="with-note-style">{a.style}</span>
              </figcaption>
            </figure>
          </div>
        </InView>

        <InView as="section" id="how" className="halo-sec">
          <div className="halo-intro">
            <h2 className="halo-h2 rise">How it works</h2>
          </div>
          <ol className="with-steps">
            <li className="rise" style={{ ['--i' as string]: 1 }}>
              <span className="with-step-n">1</span>
              <p className="halo-card-title">Design your pendant</p>
              <p className="halo-card-sub">Enter your birth details. Each aspect in your chart becomes a line, and the lines become your pendant.</p>
            </li>
            <li className="rise" style={{ ['--i' as string]: 2 }}>
              <span className="with-step-n">2</span>
              <p className="halo-card-title">Add {a.first}’s reading</p>
              <p className="halo-card-sub">Choose it beside your pendant when you order, for {formatUSD(a.priceCents)}.</p>
            </li>
            <li className="rise" style={{ ['--i' as string]: 3 }}>
              <span className="with-step-n">3</span>
              <p className="halo-card-title">Wear it, read it</p>
              <p className="halo-card-sub">Your pendant is cast to order and finished by hand in Brooklyn. {a.first}’s reading comes ahead of it.</p>
            </li>
          </ol>
        </InView>

        <InView as="section" id="reading" className="halo-sec">
          <div className="with-sample">
            <div className="with-sample-head rise">
              <h2 className="halo-h2">One line, read</h2>
              <p className="halo-body">{READING_TERMS.includes[0]}. {READING_TERMS.includes[1]}.</p>
            </div>
            <div className="rise" style={{ ['--i' as string]: 1 }}><SampleReading astrologer={a} large /></div>
          </div>
        </InView>

        <InView as="section" className="halo-sec">
          <div className="halo-closing rise">
            <Image src={CLOSING_IMAGE.src} alt={CLOSING_IMAGE.alt} fill sizes="100vw" />
            <div className="halo-closing-copy">
              <h2 className="halo-h2">Your sky is waiting</h2>
              <DesignLink className="btn halo-btn-light">Design yours</DesignLink>
            </div>
          </div>
        </InView>
        <p className="with-proto">Prototype. {a.name} is a placeholder astrologer, and the portrait, words, prices and dates on this page are stand-ins.</p>
      </main>

      <HaloFooter />
    </div>
  );
}
