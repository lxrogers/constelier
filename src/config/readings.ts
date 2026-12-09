// Astrologer readings: a prototype for the astrologer partnership pilot.
//
// PLACEHOLDER. Every astrologer below is made up: names, bios, prices,
// samples and dates are stand-ins until real partners sign on. The reading's
// terms (length, format, turnaround) are stand-ins too, until the reading
// product is decided. Nothing here is charged: checkout ignores readings.
//
// The prototype is off for visitors. It turns on per browser from
// /prototypes/readings, or by landing on a co-branded page (/with/[slug]).

export interface Astrologer {
  slug: string;
  name: string;
  first: string;       // "Mara", for "Add Mara's reading"
  initial: string;     // the stand-in portrait's monogram
  style: string;       // one line on how they read
  priceCents: number;
  // Stand-in: null until a real portrait is in public/readings/.
  portraitSrc: string | null;
  bio: string[];
  // A quote for their co-branded page.
  note: string;
  // A short sample reading of one line, from a made-up chart.
  sample: { aspect: string; glyph: string; paragraphs: string[] };
  // A time-bound collaboration: shown as one quiet line.
  collab: { until: string; slots: number };
}

export const READING_TERMS = {
  title: 'A reading of your lines',
  // PLACEHOLDER terms, pending the reading product decision.
  includes: [
    'Every line in your pendant, read for you by hand',
    'About 1,500 words, sent to you as a PDF',
    'Arrives within 10 days of your order, ahead of the pendant',
  ],
  privacy: 'Your birth details are shared with your astrologer only to write your reading.',
};

export const ASTROLOGERS: Astrologer[] = [
  {
    slug: 'mara-vell',
    name: 'Mara Vell',
    first: 'Mara',
    initial: 'M',
    style: 'Reads a chart like a letter',
    priceCents: 4500,
    portraitSrc: null,
    bio: [
      'Mara writes readings that sound like letters from someone who knows you well. She starts from the aspects, the pulls and the ease between your planets, because she finds that is where a chart says the most.',
      'Placeholder bio: a real partner’s own words go here.',
    ],
    note: 'I read every chart from its aspects first. They are the tensions and the ease between your planets, and here they are the lines you wear.',
    sample: {
      aspect: 'Venus trine Jupiter',
      glyph: '△',
      paragraphs: [
        'This is the long, easy line that runs across the lower half of your pendant. Venus is what you love and how you love it; Jupiter is where life opens out. A trine lets them talk without effort.',
        'You may notice that generosity comes back to you, often from people you did not expect. The work for you is not to take that ease for granted, and to say yes to it on purpose.',
      ],
    },
    collab: { until: 'January 10', slots: 10 },
  },
  {
    slug: 'theo-lind',
    name: 'Theo Lind',
    first: 'Theo',
    initial: 'T',
    style: 'Plain-spoken and psychological',
    priceCents: 6500,
    portraitSrc: null,
    bio: [
      'Theo reads charts the way a good friend asks questions: directly, and with room for you to disagree. His readings dwell on the hard lines, the squares and oppositions, and what they ask of you.',
      'Placeholder bio: a real partner’s own words go here.',
    ],
    note: 'The hard lines are the interesting ones. A square in your chart is a question you keep being asked.',
    sample: {
      aspect: 'Moon square Saturn',
      glyph: '□',
      paragraphs: [
        'The short bar near the top of your pendant joins your Moon to Saturn at a right angle. It is the part of you that wants comfort, meeting the part that wants to have earned it.',
        'People with this line often learned early to look after themselves. The question it keeps asking is when you will let someone else do that too.',
      ],
    },
    collab: { until: 'January 10', slots: 10 },
  },
  {
    slug: 'ines-duarte',
    name: 'Ines Duarte',
    first: 'Ines',
    initial: 'I',
    style: 'Warm and practical',
    priceCents: 3000,
    portraitSrc: null,
    bio: [
      'Ines writes plainly. Each line in your pendant gets its own short section, and each ends with one thing to try, so you can come back to it on an ordinary day.',
      'Placeholder bio: a real partner’s own words go here.',
    ],
    note: 'A reading should be easy to come back to. One line, one section, one thing to try.',
    sample: {
      aspect: 'Sun sextile Mars',
      glyph: '⚹',
      paragraphs: [
        'The thin line on the right of your pendant links your Sun and Mars. You get going easily when the reason is your own.',
        'Something to try: pick the task you have been avoiding and give it a personal reason, not a deadline.',
      ],
    },
    collab: { until: 'January 10', slots: 10 },
  },
];

export const FEATURED_SLUG = 'mara-vell';

export function astrologerBySlug(slug: string | null | undefined): Astrologer | null {
  return ASTROLOGERS.find((a) => a.slug === slug) ?? null;
}

export const FEATURED = astrologerBySlug(FEATURED_SLUG)!;
