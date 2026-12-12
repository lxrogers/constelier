import { parseDesign } from '@/lib/commerce/design';
import { getDb } from '@/lib/db/client';
import { normalizeUSPhone } from '@/lib/auth/phone';
import { recordQuoteRequest } from '@/lib/auth/request-account';

// Saves a quote request and the customer's account (see request-account.ts).
// The configurator still sends the request to Formspree as well, so the maker
// is notified even if this fails.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const firstName = typeof body?.firstName === 'string' ? body.firstName.trim().slice(0, 60) : '';
  const channel = body?.channel === 'email' ? 'email' : body?.channel === 'sms' ? 'sms' : null;
  const raw = typeof body?.contact === 'string' ? body.contact.trim() : '';
  if (!firstName || !channel || !raw) return Response.json({ error: 'name and contact are required' }, { status: 400 });

  let contact: string | null;
  if (channel === 'sms') contact = normalizeUSPhone(raw);
  else contact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) && raw.length <= 200 ? raw.toLowerCase() : null;
  if (!contact) {
    return Response.json({ error: channel === 'sms' ? 'Enter a US mobile number.' : 'Enter a valid email.' }, { status: 400 });
  }

  const dbReady = getDb();
  if (!dbReady) return Response.json({ saved: false, reason: 'no database' });
  try {
    const { db } = await dbReady;
    const design = body?.design ? parseDesign(body.design) : null;
    const designQuery = typeof body?.designQuery === 'string' ? body.designQuery.slice(0, 2000) : '';
    await recordQuoteRequest(db, { channel, contact, firstName }, design, designQuery);
    return Response.json({ saved: true, channel, contact });
  } catch (err) {
    console.error('Quote request could not be saved:', err);
    return Response.json({ error: 'could not save request' }, { status: 500 });
  }
}
