"use client";

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import {
  ErrorCode,
  GoogleSignIn,
} from '@capawesome/capacitor-google-sign-in';

export interface AuthUser {
  id: number;
  username: string;
  email: string | null;
  displayName: string | null;
  role: string;
  status: string;
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const GOOGLE_CALLBACK_URL = '/auth/google/callback';

function getErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    if (error.code === ErrorCode.SignInCanceled) return 'Google sign-in was canceled.';
    if (error.code === ErrorCode.NoCredentialAvailable) {
      return 'No Google account is available on this device.';
    }
    if (error.code === ErrorCode.ProviderConfigurationError) {
      return 'Google sign-in is unavailable. Check Google Play services and try again.';
    }
  }
  return error instanceof Error ? error.message : 'Google sign-in failed. Please try again.';
}

export default function UserAuthModal() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const isLocalhost = typeof window !== 'undefined' && 
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname === '[::1]') &&
    process.env.NODE_ENV !== 'production';

  useEffect(() => {
    setIsMounted(true);
    const syncSession = async () => {
      try {
        const response = await fetch('/api/auth');
        const data = await response.json();
        setCurrentUser(response.ok && data.success ? data.user : null);
      } catch {
        setCurrentUser(null);
      } finally {
        setIsSessionReady(true);
      }
    };
    const handleAuth = (event: Event) => {
      setCurrentUser((event as CustomEvent<AuthUser | null>).detail);
      setIsSessionReady(true);
    };
    const handleOpen = () => {
      setErrorMsg(null);
      setIsOpen(true);
    };
    void syncSession();
    window.addEventListener('userAuthChange', handleAuth);
    window.addEventListener('openAuthModal', handleOpen);
    return () => {
      window.removeEventListener('userAuthChange', handleAuth);
      window.removeEventListener('openAuthModal', handleOpen);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const loginWithDev = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ devLogin: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to sign in.');
      }
      setCurrentUser(data.user);
      window.dispatchEvent(new CustomEvent('userAuthChange', { detail: data.user }));
      setIsOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Dev sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    if (!GOOGLE_CLIENT_ID) {
      setErrorMsg('Google sign-in is not configured. Please try again later.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const nonceResponse = await fetch('/api/auth/google/nonce', { method: 'POST' });
      const nonceData = await nonceResponse.json();
      if (!nonceResponse.ok || !nonceData.success || typeof nonceData.nonce !== 'string') {
        throw new Error(nonceData.error || 'Unable to start Google sign-in.');
      }

      const isWeb = Capacitor.getPlatform() === 'web';
      await GoogleSignIn.initialize({
        clientId: GOOGLE_CLIENT_ID,
        ...(isWeb ? { redirectUrl: `${window.location.origin}${GOOGLE_CALLBACK_URL}` } : {}),
      });
      const result = await GoogleSignIn.signIn({ nonce: nonceData.nonce });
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

      const user: AuthUser = data.user;
      setCurrentUser(user);
      window.dispatchEvent(new CustomEvent('userAuthChange', { detail: user }));
      setIsOpen(false);
    } catch (error: unknown) {
      setErrorMsg(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const logoutUser = async () => {
    try {
      const response = await fetch('/api/auth', { method: 'DELETE' });
      if (!response.ok) throw new Error('Unable to sign out of Sourashtra Chef.');
      setCurrentUser(null);
      window.dispatchEvent(new CustomEvent('userAuthChange', { detail: null }));
      setIsOpen(false);

      if (GOOGLE_CLIENT_ID && Capacitor.isNativePlatform()) {
        try {
          await GoogleSignIn.initialize({ clientId: GOOGLE_CLIENT_ID });
          await GoogleSignIn.signOut();
        } catch (error) {
          console.error('Unable to clear Google credential state:', error);
        }
      }
    } catch (error: unknown) {
      setErrorMsg(error instanceof Error ? error.message : 'Unable to sign out.');
    }
  };

  const deleteAccount = async () => {
    if (deleteConfirmation !== 'DELETE') return;

    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/account', { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Unable to delete your account. Please try again.');
      }

      try {
        localStorage.removeItem('activeProfileId');
        localStorage.removeItem('currentSourashtraWeeklyCombosV3');
        localStorage.removeItem('pinnedSourashtraWeeklyCombosV3');
        for (let index = localStorage.length - 1; index >= 0; index -= 1) {
          const key = localStorage.key(index);
          if (key?.startsWith('checkedWeeklyShoppingItemsV1:')) {
            localStorage.removeItem(key);
          }
        }
      } catch (error) {
        console.error('Unable to clear local account data after deletion:', error);
      }

      if (GOOGLE_CLIENT_ID && Capacitor.isNativePlatform()) {
        try {
          await GoogleSignIn.initialize({ clientId: GOOGLE_CLIENT_ID });
          await GoogleSignIn.signOut();
        } catch (error) {
          console.error('Unable to clear Google credential state after account deletion:', error);
        }
      }

      setCurrentUser(null);
      window.dispatchEvent(new CustomEvent('userAuthChange', { detail: null }));
      setIsOpen(false);
      window.location.replace('/delete-account?deleted=1');
    } catch (error: unknown) {
      setErrorMsg(error instanceof Error ? error.message : 'Unable to delete your account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const accountName = currentUser?.displayName || currentUser?.email || currentUser?.username;

  return (
    <div className="user-auth-wrapper">
      <button
        onClick={() => {
          if (isSessionReady) setIsOpen(true);
        }}
        className="user-auth-badge"
        title={currentUser ? `Signed in as ${accountName}` : 'Sign in'}
        aria-label={currentUser ? `Account: ${accountName}` : 'Sign in'}
        disabled={!isSessionReady}
      >
        <span className="user-auth-icon">👤</span>
        <span className="user-auth-name">
          {isSessionReady ? accountName || 'Sign In' : 'Checking…'}
        </span>
      </button>

      {isOpen && isMounted && createPortal(
        <div className="modal-backdrop" onClick={() => setIsOpen(false)}>
          <div className="modal-content glass-pane" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{currentUser ? 'Your Account' : 'Sign In or Create Account'}</h3>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="modal-close-btn"
                aria-label="Close account dialog"
                title="Close"
              >
                <span aria-hidden="true">✕</span>
                <span>Close</span>
              </button>
            </div>

            {currentUser ? (
              <div className="auth-account-summary">
                <p>You’re signed in as</p>
                <strong>{accountName}</strong>
                {errorMsg && (
                  <div className="auth-error-banner" role="alert">
                    ⚠️ {errorMsg}
                  </div>
                )}
                {isConfirmingDelete ? (
                  <div className="delete-account-confirmation">
                    <p>
                      This permanently deletes your account, household profiles,
                      and inventory. Type <strong>DELETE</strong> to confirm.
                    </p>
                    <input
                      className="form-input"
                      aria-label="Type DELETE to confirm account deletion"
                      autoComplete="off"
                      value={deleteConfirmation}
                      onChange={(event) => setDeleteConfirmation(event.target.value.toUpperCase())}
                    />
                    <button
                      type="button"
                      className="btn-danger-modal delete-account-confirm-btn"
                      onClick={deleteAccount}
                      disabled={loading || deleteConfirmation !== 'DELETE'}
                    >
                      {loading ? 'Deleting account…' : 'Permanently delete account'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-modal"
                      onClick={() => {
                        setIsConfirmingDelete(false);
                        setDeleteConfirmation('');
                        setErrorMsg(null);
                      }}
                      disabled={loading}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="form-actions user-modal-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setIsConfirmingDelete(true);
                        setDeleteConfirmation('');
                        setErrorMsg(null);
                      }}
                      className="btn-danger-modal"
                    >
                      Delete account
                    </button>
                    <button type="button" onClick={logoutUser} className="btn-secondary-modal">
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  Continue with your Google account to access your private inventory.
                  Google passwords are never shared with Sourashtra Chef.
                </p>

                {errorMsg && (
                  <div className="auth-error-banner" role="alert">
                    ⚠️ {errorMsg}
                  </div>
                )}

                <button
                  type="button"
                  onClick={loginWithGoogle}
                  className="google-sign-in-button full-width"
                  disabled={loading}
                >
                  <svg className="google-sign-in-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                  </svg>
                  <span>{loading ? 'Signing in with Google…' : 'Sign in with Google'}</span>
                </button>
                {isLocalhost && (
                  <button
                    type="button"
                    onClick={loginWithDev}
                    className="btn-secondary full-width"
                    style={{ marginTop: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                    disabled={loading}
                  >
                    <span>🛠️</span>
                    <span>{loading ? 'Signing in…' : 'Sign in as Local Developer'}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
