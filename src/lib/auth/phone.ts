// Phone numbers are stored in E.164 (+15555550123). US numbers only for now,
// matching US-only shipping.

export function normalizeUSPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const national = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  // NANP: area code and exchange can't start with 0 or 1.
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(national)) return null;
  return `+1${national}`;
}

export function formatUSPhone(e164: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}

// Better Auth needs an email on every user. Phone-only accounts get this
// placeholder until the customer gives a real one (at checkout, or by linking
// Google or Apple). Never send mail to it.
export const PLACEHOLDER_EMAIL_DOMAIN = 'phone.constelier.invalid';

export function placeholderEmail(e164: string) {
  return `${e164.replace(/\D/g, '')}@${PLACEHOLDER_EMAIL_DOMAIN}`;
}

export function isPlaceholderEmail(email: string) {
  return email.endsWith(`@${PLACEHOLDER_EMAIL_DOMAIN}`);
}
