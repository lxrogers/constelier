import type { Metadata } from 'next';
import MayPendant from './MayPendant';

export const metadata: Metadata = { title: 'May pendant · CONSTELIER prototype', robots: { index: false, follow: false } };
export default function Page() { return <MayPendant />; }
