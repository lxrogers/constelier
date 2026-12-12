import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/server';
import SignInForm from '../components/SignInForm';
import '../../bag/bag.css';
import '../account.css';

export const metadata: Metadata = { title: 'Sign in · CONSTELIER' };
export const dynamic = 'force-dynamic';

// Only same-site paths, so the link can't bounce someone elsewhere.
function safeNext(next: string | undefined) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/account';
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getSession(await headers())) redirect(next);
  return (
    <main className="shop-page">
      <div className="shop-card">
        <h1 className="shop-title">Sign in</h1>
        <SignInForm next={next} />
      </div>
    </main>
  );
}
