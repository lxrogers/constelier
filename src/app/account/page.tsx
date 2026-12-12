import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { and, desc, eq } from 'drizzle-orm';
import { getSession } from '@/lib/auth/server';
import { getDb } from '@/lib/db/client';
import { accounts, quoteRequests } from '@/lib/db/schema';
import { formatUSPhone, isPlaceholderEmail } from '@/lib/auth/phone';
import { describeDesign } from '@/lib/commerce/design';
import AccountActions from './components/AccountActions';
import '../bag/bag.css';
import './account.css';

export const metadata: Metadata = { title: 'Your account · CONSTELIER' };
export const dynamic = 'force-dynamic';

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export default async function AccountPage() {
  const session = await getSession(await headers());
  if (!session) redirect('/account/sign-in');
  const { user } = session;
  const { db } = await getDb()!;

  const [requests, google] = await Promise.all([
    db.select().from(quoteRequests).where(eq(quoteRequests.userId, user.id)).orderBy(desc(quoteRequests.createdAt)).limit(20),
    db.select({ id: accounts.id }).from(accounts)
      .where(and(eq(accounts.userId, user.id), eq(accounts.providerId, 'google'))).limit(1),
  ]);
  const phone = (user as { phoneNumber?: string | null }).phoneNumber;

  return (
    <main className="shop-page">
      <div className="shop-card">
        <h1 className="shop-title">{user.name ? `Hello, ${user.name}` : 'Your account'}</h1>
        <div>
          {phone && <div className="account-row"><span>Mobile</span><span>{formatUSPhone(phone)}</span></div>}
          {!isPlaceholderEmail(user.email) && (
            <div className="account-row"><span>Email</span><span>{user.email}</span></div>
          )}
        </div>

        <section className="account-section">
          <h2>Your designs</h2>
          {requests.length === 0 ? (
            <p className="account-lede">
              Nothing here yet. <Link href="/chart" className="account-link">Design a pendant</Link>
            </p>
          ) : (
            <ul className="account-requests">
              {requests.map((r) => (
                <li key={r.id} className="account-request">
                  {r.designQuery
                    ? <Link href={`/chart?${r.designQuery}`} className="account-link">{r.spec ? describeDesign(r.spec).subtitle : 'Your design'}</Link>
                    : <span>{r.spec ? describeDesign(r.spec).subtitle : 'Your design'}</span>}
                  <time dateTime={r.createdAt.toISOString()}>Quote requested {dateFmt.format(r.createdAt)}</time>
                </li>
              ))}
            </ul>
          )}
        </section>

        <AccountActions
          googleAvailable={Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)}
          googleLinked={google.length > 0}
        />
      </div>
    </main>
  );
}
