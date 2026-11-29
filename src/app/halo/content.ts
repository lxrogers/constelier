// Copy and imagery for the homepage.
import type { BirthData } from '@/lib/natal-chords';

export const DESIGN_PATH = '/chart';

// The bench film in the "Handcrafted in Brooklyn" section: the same clip at
// two sizes, each as HEVC with an H.264 fallback (public/video).
export const MAKER_FILM = {
  poster: '/video/maker-poster.jpg',
  label: 'At the bench: shaping a pendant with a rotary tool, then the finished piece on its chain',
  sources: [
    { src: '/video/maker-480-hevc.mp4', type: 'video/mp4; codecs="hvc1"', media: '(max-width: 860px)' },
    { src: '/video/maker-480.mp4', type: 'video/mp4', media: '(max-width: 860px)' },
    { src: '/video/maker-720-hevc.mp4', type: 'video/mp4; codecs="hvc1"' },
    { src: '/video/maker-720.mp4', type: 'video/mp4' },
  ],
};

const SYDNEY = { sky: 'June 21, 2010', detail: '3:40 AM · Sydney' };

// The charts under "No two are alike": each is drawn flat and becomes its pendant when pointed at.
export interface SkyChartCard { sky: string; detail: string; birth: BirthData }

export const SKY_CHARTS: SkyChartCard[] = [
  { sky: 'June 21, 1994', detail: '2:30 PM · New York', birth: { year: 1994, month: 6, day: 21, hour: 14, minute: 30, lat: 40.7128, lon: -74.006 } },
  { sky: 'January 1, 2000', detail: '12:00 PM · Lexington', birth: { year: 2000, month: 1, day: 1, hour: 12, minute: 0, lat: 38.0406, lon: -84.5037 } },
  { sky: 'October 3, 1989', detail: '6:10 AM · Los Angeles', birth: { year: 1989, month: 10, day: 3, hour: 6, minute: 10, lat: 34.0522, lon: -118.2437 } },
  { ...SYDNEY, birth: { year: 2010, month: 6, day: 21, hour: 3, minute: 40, lat: -33.8688, lon: 151.2093 } },
];

export const CLOSING_IMAGE = {
  src: '/renders/photo/wall-dangle_sydney-2010.jpg',
  alt: 'Gold pendant hanging in sunlight, casting its shadow on a wall',
  caption: `${SYDNEY.sky} · ${SYDNEY.detail}`,
};
