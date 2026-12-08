"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { GoogleSignIn } from '@capawesome/capacitor-google-sign-in';

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

export default function GoogleSignInCallbackPage() {
  const started = useRef(false);
  const [message, setMessage] = useState('Completing Google sign-in…');
  const [mobileReturnUrl, setMobileReturnUrl] = useState<string | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const completeSignIn = async () => {
      try {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const searchParams = new URLSearchParams(window.location.search);
        const oauthError = hashParams.get('error') || searchParams.get('error');
        if (oauthError) {
          throw new Error(`Google sign-in failed: ${oauthError}`);
        }

        const stateParam = hashParams.get('state') || '';
        if (stateParam) {
          const stateParams = new URLSearchParams(stateParam);
          const mobileRedirect = stateParams.get('mobile_redirect') || '';
          if (
            (mobileRedirect.startsWith('exp://') ||
              mobileRedirect.startsWith('sourashtrachef://')) &&
            hashParams.get('id_token')
          ) {
            const targetUrl = `${mobileRedirect}${window.location.hash}`;
            setMobileReturnUrl(targetUrl);
            setMessage('Sign-in verified. Returning to Sourashtra Chef…');
            window.location.href = targetUrl;
            return;
          }
        }

        if (!GOOGLE_CLIENT_ID) throw new Error('Google sign-in is not configured.');

        await GoogleSignIn.initialize({
          clientId: GOOGLE_CLIENT_ID,
          redirectUrl: `${window.location.origin}/auth/google/callback`,
        });
        const result = await GoogleSignIn.handleRedirectCallback();
        if (!result.idToken) throw new Error('Google did not return a sign-in token.');

        const response = await fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: result.idToken }),
        });
        const data = await response.json();
        if (!response.ok || !data.success) {
          throw new Error(data.error || 'Google sign-in failed.');
        }

        window.dispatchEvent(new CustomEvent('userAuthChange', { detail: data.user }));
        window.location.replace('/');
      } catch (error: unknown) {
        setMessage(error instanceof Error ? error.message : 'Google sign-in failed. Please try again.');
      }
    };

    void completeSignIn();
  }, []);

  return (
    <main className="container" style={{ padding: '4rem 1rem', textAlign: 'center' }}>
      <section className="glass-pane" style={{ maxWidth: '32rem', margin: '0 auto', padding: '2rem' }}>
        <h1 className="page-title">Google sign-in</h1>
        <p role="status">{message}</p>
        {mobileReturnUrl ? (
          <a className="btn-primary" href={mobileReturnUrl} style={{ display: 'inline-block', marginTop: '1rem' }}>
            Open Sourashtra Chef App
          </a>
        ) : message !== 'Completing Google sign-in…' ? (
          <Link className="btn-primary" href="/">Return to Sourashtra Chef</Link>
        ) : null}
      </section>
    </main>
  );
}
