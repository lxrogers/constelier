import 'server-only';
import { sendSms, smsConfigured } from '@/lib/messaging/providers';
import { normalizePhone } from '@/lib/quotes/contact';

// A text to the maker's own phone when someone asks for a quote. The number
// lives in OWNER_NOTIFY_PHONE, so it is sent only where that is set (the live
// site, normally). Never throws: the request is already saved by now.
export async function textOwnerAboutRequest(opts: { firstName: string; channel: 'email' | 'sms'; link: string }) {
  const raw = process.env.OWNER_NOTIFY_PHONE?.trim();
  if (!raw) return;
  const to = normalizePhone(raw);
  if (!to) return console.error('[notice] OWNER_NOTIFY_PHONE is not a phone number; no text sent.');
  if (!smsConfigured()) return console.error('[notice] OWNER_NOTIFY_PHONE is set but Twilio is not; no text sent.');

  const env = process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? 'unknown';
  const where = env === 'production' ? '' : ` (${env})`;
  const reply = opts.channel === 'sms' ? 'text' : 'email';
  try {
    await sendSms({
      to,
      body: `Constelier${where}: new quote request from ${opts.firstName}, who wants a reply by ${reply}.\n${opts.link}`,
      statusCallback: null,
    });
  } catch (err) {
    console.error('[notice] could not text the owner:', (err as Error).message);
  }
}
