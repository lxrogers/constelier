// Copy and imagery for the homepage.
import type { BirthData } from '@/lib/natal-chords';

export const DESIGN_PATH = '/chart';

// The bench film in the "Handcrafted in Brooklyn" section: the same clip at
// two sizes (1080p, and 720p for narrow screens), each as AV1, then HEVC, then
// H.264; a browser takes the first it can play (public/video, made with
// ffmpeg from the Final Cut master).
const NARROW = '(max-width: 860px)';
const AV1 = 'video/mp4; codecs="av01.0.08M.10"', HEVC = 'video/mp4; codecs="hvc1"', H264 = 'video/mp4';
export const MAKER_FILM = {
  poster: '/video/maker-poster.jpg',
  label: 'At the bench: shaping a pendant with a rotary tool, then the finished piece on its chain',
  sources: [
    { src: '/video/maker-720-av1.mp4', type: AV1, media: NARROW },
    { src: '/video/maker-720-hevc.mp4', type: HEVC, media: NARROW },
    { src: '/video/maker-720.mp4', type: H264, media: NARROW },
    { src: '/video/maker-1080-av1.mp4', type: AV1 },
    { src: '/video/maker-1080-hevc.mp4', type: HEVC },
    { src: '/video/maker-1080.mp4', type: H264 },
  ],
};

// The charts under "No two are alike": each is drawn flat and becomes its pendant when pointed at.
export interface SkyChartCard { sky: string; detail: string; birth: BirthData }

export const SKY_CHARTS: SkyChartCard[] = [
  { sky: 'June 21, 1994', detail: '2:30 PM · New York', birth: { year: 1994, month: 6, day: 21, hour: 14, minute: 30, lat: 40.7128, lon: -74.006 } },
  { sky: 'January 1, 2000', detail: '12:00 PM · Lexington', birth: { year: 2000, month: 1, day: 1, hour: 12, minute: 0, lat: 38.0406, lon: -84.5037 } },
  { sky: 'October 3, 1989', detail: '6:10 AM · Los Angeles', birth: { year: 1989, month: 10, day: 3, hour: 6, minute: 10, lat: 34.0522, lon: -118.2437 } },
  { sky: 'June 21, 2010', detail: '3:40 AM · Sydney', birth: { year: 2010, month: 6, day: 21, hour: 3, minute: 40, lat: -33.8688, lon: 151.2093 } },
];

export const CLOSING_IMAGE = {
  src: '/renders/photo/wall-dangle_sydney-2010.jpg',
  alt: 'Gold pendant hanging in sunlight, casting its shadow on a wall',
};
