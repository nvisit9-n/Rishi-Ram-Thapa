import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { signInWithPopup, signOut } from 'firebase/auth';
import { Lock, ShieldCheck } from 'lucide-react';
import {
  auth,
  getFirebaseSecurityPosture,
  googleProvider,
  verifyOwnerAccessStatus,
} from '../firebase';
import { usePageSeo } from '../utils/seo';
import { appendAdminAuditEntry } from '../utils/securityGuards';
import { postServerAuditEvent } from '../services/apiClient';

function mapSafeAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in popup was closed before completing verification.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error during sign-in. Please check your connection and try again.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many sign-in attempts. Please wait a few minutes and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized for sign-in.';
  }
  return 'Unable to complete Google sign-in. Please verify popup permissions and try again.';
}

interface AdminLoginPageProps {
  isOwner: boolean;
  authReady: boolean;
}

export function AdminLoginPage({ isOwner, authReady }: AdminLoginPageProps) {
  usePageSeo({
    title: 'Admin Login — Rishi Ram Thapa',
    description: 'Verified owner sign-in for Rishi Ram Thapa content management.',
    path: '/admin/login',
    noIndex: true,
  });

  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authReady && isOwner) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const accessStatus = await verifyOwnerAccessStatus(result.user);
      if (accessStatus === 'transient_error') {
        setError(
          'Firestore is temporarily unreachable to verify admin access. Please check your internet connection and try again.'
        );
        return;
      }
      if (accessStatus !== 'authorized') {
        await signOut(auth);
        setError('Access denied. This Google account is not authorized to administer this site.');
        return;
      }
      const posture = getFirebaseSecurityPosture(result.user);
      const authStatus = posture.mfaEnrolledCount > 0 ? 'PASS' : 'WARNING';
      const authDetail =
        posture.mfaEnrolledCount > 0 ? 'Google Auth + Firebase MFA' : 'Google Verified Account';
      appendAdminAuditEntry('Admin Sign-In Verified', authDetail, authStatus);
      void postServerAuditEvent('admin_sign_in_verified', authDetail, authStatus, {
        mfaFactorCount: posture.mfaEnrolledCount,
      });
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setError(mapSafeAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[75vh] bg-[var(--surface-soft)] dark:bg-[#071021] flex items-center justify-center px-5 py-16 transition-colors">
      <div
        style={{ borderRadius: 'var(--radius-card)' }}
        className="w-full max-w-md p-8 bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-800 shadow-sm space-y-6"
      >
        <div className="space-y-2">
          <div className="w-10 h-10 rounded-md bg-[var(--brand-accent)]/10 text-[var(--brand-accent)] flex items-center justify-center">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold text-[var(--brand-primary)] dark:text-white">
            Owner Admin Portal
          </h1>
          <p className="text-sm text-[#687386] dark:text-slate-300 leading-relaxed">
            Sign in with your verified Google account to publish articles, update Loksewa &amp; NRB notes, manage portfolio works, and review contact messages.
          </p>
        </div>

        <div className="p-3.5 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200/80 dark:border-slate-800 flex items-center gap-2.5 text-xs text-[#687386] dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
          <span>Restricted to verified site administrator Google authentication</span>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGoogleSignIn()}
          className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 min-h-[46px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 disabled:opacity-60 rounded-md transition-opacity"
        >
          <span>{loading ? 'Verifying Credentials...' : 'Sign In with Google'}</span>
        </button>
      </div>
    </div>
  );
}
