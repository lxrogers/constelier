'use client';

import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth/client';

// Sign out, and link Google when the server has it configured.
export default function AccountActions({ googleAvailable, googleLinked }: {
  googleAvailable: boolean;
  googleLinked: boolean;
}) {
  const router = useRouter();

  async function signOut() {
    await authClient.signOut({});
    router.replace('/');
    router.refresh();
  }

  return (
    <div className="account-actions">
      {googleAvailable && !googleLinked && (
        <button
          type="button" className="account-text-btn"
          onClick={() => authClient.linkSocial({ provider: 'google', callbackURL: '/account' })}
        >
          Also sign in with Google
        </button>
      )}
      <button type="button" className="account-text-btn" onClick={signOut}>Sign out</button>
    </div>
  );
}
