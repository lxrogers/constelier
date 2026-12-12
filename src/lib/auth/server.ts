import 'server-only';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { phoneNumber } from 'better-auth/plugins';
import { nextCookies } from 'better-auth/next-js';
import { getDb } from '@/lib/db/client';
import { users, sessions, accounts, verifications } from '@/lib/db/schema';
import { normalizeUSPhone, placeholderEmail } from './phone';
import { sendSignInCode, checkSignInCode, smsProvider } from './sms';

// Accounts without passwords: a customer signs in with a code texted to their
// phone. Needs DATABASE_URL and BETTER_AUTH_SECRET. Google sign-in turns on
// when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set, and can be linked
// to an existing phone account from /account.

function createAuth(db: NonNullable<Awaited<ReturnType<typeof getDb>>>['db']) {
  const google = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }
    : undefined;

  return betterAuth({
    appName: 'Constelier',
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined),
    trustedOrigins: process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : undefined,
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
    }),
    session: {
      expiresIn: 60 * 60 * 24 * 60, // 60 days
      updateAge: 60 * 60 * 24, // refresh at most daily
    },
    socialProviders: google ? { google } : {},
    account: {
      // Linking happens while signed in, so the customer has already proved
      // they own the phone number.
      accountLinking: { enabled: true, trustedProviders: ['google', 'apple'], allowDifferentEmails: true },
    },
    plugins: [
      phoneNumber({
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 5,
        phoneNumberValidator: (n) => normalizeUSPhone(n) === n,
        sendOTP: ({ phoneNumber: to, code }) => sendSignInCode(to, code),
        ...(smsProvider() === 'twilio'
          ? { verifyOTP: ({ phoneNumber: to, code }) => checkSignInCode(to, code) }
          : {}),
        // A number nobody has used before still gets an account on first sign-in.
        signUpOnVerification: {
          getTempEmail: (n) => placeholderEmail(n),
          getTempName: () => '',
        },
      }),
      nextCookies(), // must stay last
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

const g = globalThis as typeof globalThis & { __constelierAuth?: Promise<Auth> };

// Null when there is no database (accounts can't exist without one).
export function getAuth(): Promise<Auth> | null {
  const dbReady = getDb();
  if (!dbReady) return null;
  if (!g.__constelierAuth) {
    g.__constelierAuth = dbReady.then(({ db }) => createAuth(db));
    g.__constelierAuth.catch(() => { g.__constelierAuth = undefined; });
  }
  return g.__constelierAuth;
}

export async function getSession(headers: Headers) {
  const auth = getAuth();
  if (!auth) return null;
  return (await auth).api.getSession({ headers });
}
