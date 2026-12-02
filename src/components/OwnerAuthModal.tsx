import { useEffect, useState } from 'react';
import { Lock, LogIn, ShieldCheck, X } from 'lucide-react';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  OWNER_EMAIL,
  auth,
  googleProvider,
  isVerifiedOwnerUser,
} from '../firebase';

interface OwnerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function OwnerAuthModal({ isOpen, onClose }: OwnerAuthModalProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (!isVerifiedOwnerUser(result.user)) {
        await signOut(auth);
        setErrorMsg(
          `Access denied (${result.user.email || 'unknown account'}). Only ${OWNER_EMAIL} can edit this portfolio.`
        );
        return;
      }
      onClose();
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          `Domain "${window.location.hostname}" is not authorized yet in Firebase Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Sign-in popup was blocked by your browser. Please allow popups and try again.');
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        const message =
          error instanceof Error ? error.message : 'Google sign-in could not be completed.';
        setErrorMsg(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8EDF4] dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
            <h2
              id="owner-auth-title"
              className="text-base font-bold text-[#0B1933] dark:text-white"
            >
              Owner Access
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close owner login"
            className="inline-flex items-center justify-center w-9 h-9 text-[#64748B] hover:text-[#0B1933] dark:text-slate-400 dark:hover:text-white rounded-lg"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1933] dark:text-white">
              <ShieldCheck className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
              <span>Protected Portfolio Administration</span>
            </div>
            <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
              Visitors can browse this website in view-only mode. Editing colors, pages, services,
              images, and files is restricted exclusively to{' '}
              <strong className="text-[#0B1933] dark:text-white">{OWNER_EMAIL}</strong>.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-90 disabled:opacity-50 rounded-lg transition-opacity"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>{loading ? 'Verifying Google Account...' : 'Sign in with Google'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
