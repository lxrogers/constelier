'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth/client';
import { normalizeUSPhone, formatUSPhone } from '@/lib/auth/phone';

// Two steps, no password: a mobile number, then the 6-digit code texted to it.
// A number that sent a quote request already has an account, and the code
// claims it; a new number gets an account on the spot.
export default function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resent, setResent] = useState(false);

  async function sendCode(to: string) {
    const { error: err } = await authClient.phoneNumber.sendOtp({ phoneNumber: to });
    if (err) throw new Error(err.status === 429 ? 'Too many tries. Wait a minute and try again.' : 'Could not send a code to that number.');
  }

  async function handlePhone(e: React.FormEvent) {
    e.preventDefault();
    const e164 = normalizeUSPhone(phoneInput);
    if (!e164) { setError('Enter a US mobile number.'); return; }
    setBusy(true);
    setError('');
    try {
      await sendCode(e164);
      setPhone(e164);
      setStep('code');
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function handleCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: err } = await authClient.phoneNumber.verify({ phoneNumber: phone, code: code.trim() });
    if (err) {
      setBusy(false);
      setError(err.status === 403 ? 'Too many wrong codes. Send a new one.' : 'That code is not right, or it has expired.');
      return;
    }
    router.replace(next);
    router.refresh();
  }

  async function handleResend() {
    setError('');
    try {
      await sendCode(phone);
      setResent(true);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (step === 'code') {
    return (
      <form className="account-form" onSubmit={handleCode}>
        <p className="account-lede">Enter the code sent to {formatUSPhone(phone)}.</p>
        <div className="account-field">
          <label htmlFor="signin-code">Code</label>
          <input
            id="signin-code" className="account-code" inputMode="numeric" autoComplete="one-time-code"
            pattern="[0-9]{6}" maxLength={6} required autoFocus
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        {error && <p className="shop-error">{error}</p>}
        <button type="submit" className="shop-btn shop-btn-wide" disabled={busy || code.length !== 6}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <div className="account-actions">
          <button type="button" className="account-text-btn" onClick={handleResend}>
            {resent ? 'Sent again' : 'Send a new code'}
          </button>
          <button type="button" className="account-text-btn" onClick={() => { setStep('phone'); setCode(''); setError(''); setResent(false); }}>
            Use a different number
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className="account-form" onSubmit={handlePhone}>
      <p className="account-lede">We will text you a code. There is no password.</p>
      <div className="account-field">
        <label htmlFor="signin-phone">Mobile number</label>
        <input
          id="signin-phone" type="tel" autoComplete="tel" placeholder="(555) 555-0123" required autoFocus
          value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)}
        />
      </div>
      {error && <p className="shop-error">{error}</p>}
      <button type="submit" className="shop-btn shop-btn-wide" disabled={busy}>
        {busy ? 'Sending…' : 'Text me a code'}
      </button>
      <p className="account-fine">US numbers only. Message and data rates may apply.</p>
    </form>
  );
}
