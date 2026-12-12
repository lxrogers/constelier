import 'server-only';

// Sign-in codes go out through Twilio Verify when it is configured. Verify
// makes and checks its own code, handles carrier rules, and needs no A2P
// 10DLC registration. Without it, codes are printed to the server log so the
// flow works locally; production refuses to run that way.
//
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID

const VERIFY_BASE = 'https://verify.twilio.com/v2/Services';

function twilio() {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const service = process.env.TWILIO_VERIFY_SERVICE_SID;
  if (!sid || !token || !service) return null;
  return { service, auth: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64') };
}

export const smsProvider = () => (twilio() ? 'twilio' : 'log');

async function verifyRequest(path: string, form: Record<string, string>) {
  const t = twilio()!;
  const res = await fetch(`${VERIFY_BASE}/${t.service}/${path}`, {
    method: 'POST',
    headers: { Authorization: t.auth, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// `code` is Better Auth's own code; Twilio Verify ignores it and sends its own.
export async function sendSignInCode(phoneNumber: string, code: string) {
  if (!twilio()) {
    if (process.env.VERCEL_ENV === 'production') {
      throw new Error('Twilio Verify is not configured, so sign-in codes cannot be sent');
    }
    console.log(`[auth] sign-in code for ${phoneNumber}: ${code} (Twilio not configured, not texted)`);
    return;
  }
  const r = await verifyRequest('Verifications', { To: phoneNumber, Channel: 'sms' });
  if (!r.ok) throw new Error(`Twilio Verify send failed (${r.status}): ${r.data?.message ?? 'unknown error'}`);
}

// Only used when Twilio is configured; otherwise Better Auth checks its own code.
export async function checkSignInCode(phoneNumber: string, code: string) {
  const r = await verifyRequest('VerificationCheck', { To: phoneNumber, Code: code });
  // 404 means the verification expired or was already used.
  return r.ok && r.data?.status === 'approved';
}
