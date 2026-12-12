import 'server-only';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Db } from '@/lib/db/client';
import { users, quoteRequests } from '@/lib/db/schema';
import type { PendantDesign } from '@/lib/commerce/design';
import { placeholderEmail } from './phone';

// A quote request creates the account quietly: no code, no password. The
// phone number (or email) stays unverified until the customer signs in with a
// code sent to it, which is what claims the account. Nothing private is shown
// to anyone until then.

export interface RequestContact {
  channel: 'sms' | 'email';
  // E.164 phone number or lower-cased email.
  contact: string;
  firstName: string;
}

async function findOrCreateUser(db: Db, c: RequestContact): Promise<string> {
  const byPhone = c.channel === 'sms';
  const where = byPhone ? eq(users.phoneNumber, c.contact) : eq(users.email, c.contact);
  const [existing] = await db.select({ id: users.id, name: users.name }).from(users).where(where).limit(1);
  if (existing) {
    if (!existing.name) {
      await db.update(users).set({ name: c.firstName, updatedAt: new Date() }).where(eq(users.id, existing.id));
    }
    return existing.id;
  }
  const id = randomUUID();
  // Two requests at once for the same new number: the loser re-reads.
  const inserted = await db.insert(users).values({
    id,
    name: c.firstName,
    email: byPhone ? placeholderEmail(c.contact) : c.contact,
    emailVerified: false,
    phoneNumber: byPhone ? c.contact : null,
    phoneNumberVerified: byPhone ? false : null,
  }).onConflictDoNothing().returning({ id: users.id });
  if (inserted[0]) return inserted[0].id;
  const [winner] = await db.select({ id: users.id }).from(users).where(where).limit(1);
  if (!winner) throw new Error('could not create account for quote request');
  return winner.id;
}

export async function recordQuoteRequest(db: Db, c: RequestContact, design: PendantDesign | null, designQuery: string) {
  const userId = await findOrCreateUser(db, c);
  const [row] = await db.insert(quoteRequests).values({
    userId,
    firstName: c.firstName,
    channel: c.channel,
    contact: c.contact,
    spec: design?.spec ?? null,
    geometry: design?.geometry ?? null,
    designQuery: designQuery || null,
  }).returning({ id: quoteRequests.id });
  return { userId, requestId: row.id };
}
