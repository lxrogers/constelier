import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/lib/auth/server';

// Better Auth's endpoints: /api/auth/phone-number/send-otp, /verify,
// /get-session, /sign-out, /link-social, /callback/google, …
async function handle(request: Request) {
  const auth = getAuth();
  if (!auth) return Response.json({ error: 'accounts need a database' }, { status: 503 });
  return (await auth).handler(request);
}

export const { GET, POST } = toNextJsHandler(handle);
