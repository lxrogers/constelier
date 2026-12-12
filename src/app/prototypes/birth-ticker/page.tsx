import type { Metadata } from 'next';
import BirthTicker from './BirthTicker';

export const metadata: Metadata = { title: 'Birth ticker · CONSTELIER prototype', robots: { index: false, follow: false } };
export default function Page() { return <BirthTicker />; }
