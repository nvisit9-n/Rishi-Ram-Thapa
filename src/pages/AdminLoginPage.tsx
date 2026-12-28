import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  getMultiFactorResolver,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
  signInWithPopup,
  signOut,
  TotpMultiFactorGenerator,
  multiFactor,
  type MultiFactorError,
  type MultiFactorResolver,
  type TotpSecret,
  type User,
} from 'firebase/auth';
import { Lock, ShieldCheck } from 'lucide-react';
import {
  auth,
  getFirebaseSecurityPosture,
  hasVerifiedMfaSignIn,
  googleProvider,
  verifyOwnerAccessStatus,
} from '../firebase';
import { usePageSeo } from '../utils/seo';
import { appendAdminAuditEntry } from '../utils/securityGuards';
import { postServerAuditEvent } from '../services/apiClient';

function getAuthErrorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code || '').toLowerCase()
    : '';
}

function mapSafeAuthError(err: unknown, stage = 'sign-in'): string {
  const code = getAuthErrorCode(err);
  const suffix = code ? ` (Firebase: ${code})` : '';
  console.warn('Admin authentication step failed:', { stage, code: code || 'unknown' });
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in popup was closed before completing verification.' + suffix;
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the sign-in popup. Please allow popups for this site and try again.' + suffix;
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error during sign-in. Please check your connection and try again.' + suffix;
  }
  if (code === 'auth/too-many-requests' || code === 'auth/quota-exceeded') {
    return 'Too many verification attempts. Please wait a few minutes and try again.' + suffix;
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized for sign-in.' + suffix;
  }
  if (code === 'auth/invalid-verification-code' || code === 'auth/missing-verification-code') {
    return 'The verification code is invalid. Please check it and try again.' + suffix;
  }
  if (code === 'auth/code-expired') {
    return 'The verification code has expired. Please request a new code.' + suffix;
  }
  if (code === 'auth/operation-not-allowed' || code === 'auth/unsupported-first-factor') {
    return 'Firebase Authentication is not configured to allow this MFA operation. Enable TOTP MFA for the staging project in Firebase Console.' + suffix;
  }
  if (code === 'auth/invalid-app-credential' || code === 'auth/captcha-check-failed') {
    return 'Firebase rejected the app verification challenge. Check the staging reCAPTCHA / App Check configuration and authorized domains.' + suffix;
  }
  if (code === 'auth/multi-factor-info-not-found') {
    return 'No matching second-factor enrollment was found for this account. Sign in again and check the enrolled factor.' + suffix;
  }
  if (code === 'auth/invalid-credential') {
    return 'Google sign-in credential was rejected. Check the staging Google provider configuration and retry.' + suffix;
  }
  return 'Unable to complete sign-in verification. Please try again.' + suffix;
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
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null);
  const [selectedFactorUid, setSelectedFactorUid] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [phoneVerificationId, setPhoneVerificationId] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);
  const [enrollmentUser, setEnrollmentUser] = useState<User | null>(null);
  const [totpSecret, setTotpSecret] = useState<TotpSecret | null>(null);
  const [enrollmentCode, setEnrollmentCode] = useState('');
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    return () => {
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
    };
  }, []);

  if (authReady && isOwner && !resolver) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const finishOwnerSignIn = async (user: User) => {
    const accessStatus = await verifyOwnerAccessStatus(user);
    if (accessStatus === 'transient_error') {
      setError(
        'Firestore is temporarily unreachable to verify admin access. Please check your internet connection and try again.'
      );
      return;
    }
    if (accessStatus !== 'authorized') {
      await signOut(auth);
      setResolver(null);
      setError('Access denied. This Google account is not authorized to administer this site.');
      return;
    }

    const posture = getFirebaseSecurityPosture(user);
    if (posture.mfaEnrolledCount === 0 || !(await hasVerifiedMfaSignIn(user))) {
      await signOut(auth);
      setError('Admin access requires an enrolled authenticator-app (TOTP) second factor.');
      return;
    }
    const authStatus = 'PASS';
    const authDetail =
      posture.mfaEnrolledCount > 0 ? 'Google Auth + Firebase MFA' : 'Google Verified Account';
    appendAdminAuditEntry('Admin Sign-In Verified', authDetail, authStatus);
    void postServerAuditEvent('admin_sign_in_verified', authDetail, authStatus, {
      mfaFactorCount: posture.mfaEnrolledCount,
    });
    navigate('/admin/dashboard', { replace: true });
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const hasTotpEnrollment = multiFactor(result.user).enrolledFactors.some(
        (factor) => factor.factorId === TotpMultiFactorGenerator.FACTOR_ID
      );
      if (!hasTotpEnrollment) {
        const session = await multiFactor(result.user).getSession();
        const secret = await TotpMultiFactorGenerator.generateSecret(session);
        setEnrollmentUser(result.user);
        setTotpSecret(secret);
        setEnrollmentCode('');
        setError(null);
      } else {
        await finishOwnerSignIn(result.user);
      }
    } catch (err) {
      if (getAuthErrorCode(err) === 'auth/multi-factor-auth-required') {
        try {
          const nextResolver = getMultiFactorResolver(auth, err as MultiFactorError);
          setResolver(nextResolver);
          setSelectedFactorUid(
            (nextResolver.hints.find((hint) => hint.factorId === TotpMultiFactorGenerator.FACTOR_ID) || nextResolver.hints[0])?.uid || ''
          );
          setVerificationCode('');
          setPhoneVerificationId(null);
          setError(null);
        } catch {
          setError('Multi-factor verification could not be initialized. Please sign in again.');
        }
      } else {
        setError(mapSafeAuthError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEnrollTotp = async () => {
    if (!enrollmentUser || !totpSecret || enrollmentCode.trim().length !== 6) return;
    setError(null);
    setMfaBusy(true);
    try {
      const assertion = TotpMultiFactorGenerator.assertionForEnrollment(
        totpSecret,
        enrollmentCode.trim()
      );
      await multiFactor(enrollmentUser).enroll(assertion, 'Authenticator app');
      await enrollmentUser.getIdToken(true);
      setEnrollmentUser(null);
      setTotpSecret(null);
      setEnrollmentCode('');
      // Enrollment does not retroactively make the current single-factor session
      // an MFA-authenticated session. Sign out and require a fresh Google + TOTP
      // sign-in so Firebase issues a token containing firebase.sign_in_second_factor.
      await signOut(auth);
      setError('Authenticator enrolled successfully. Sign in again and verify your six-digit authenticator code to complete MFA login.');
    } catch (err) {
      setError(mapSafeAuthError(err));
    } finally {
      setMfaBusy(false);
    }
  };

  const selectedHint = resolver?.hints.find((hint) => hint.uid === selectedFactorUid) || null;
  const isTotpFactor = selectedHint?.factorId === TotpMultiFactorGenerator.FACTOR_ID;
  const isPhoneFactor = selectedHint?.factorId === PhoneMultiFactorGenerator.FACTOR_ID;

  const handleSendPhoneCode = async () => {
    if (!resolver || !selectedHint || !isPhoneFactor) return;
    setError(null);
    setMfaBusy(true);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, 'admin-mfa-recaptcha', {
          size: 'invisible',
        });
      }
      const provider = new PhoneAuthProvider(auth);
      const verificationId = await provider.verifyPhoneNumber(
        { multiFactorHint: selectedHint, session: resolver.session },
        recaptchaRef.current
      );
      setPhoneVerificationId(verificationId);
      setVerificationCode('');
    } catch (err) {
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
      setError(mapSafeAuthError(err));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleVerifySecondFactor = async () => {
    if (!resolver || !selectedHint || verificationCode.trim().length !== 6) return;
    setError(null);
    setMfaBusy(true);
    try {
      let assertion;
      if (isTotpFactor) {
        assertion = TotpMultiFactorGenerator.assertionForSignIn(
          selectedHint.uid,
          verificationCode.trim()
        );
      } else if (isPhoneFactor && phoneVerificationId) {
        const credential = PhoneAuthProvider.credential(
          phoneVerificationId,
          verificationCode.trim()
        );
        assertion = PhoneMultiFactorGenerator.assertion(credential);
      } else {
        setError('Select a supported second factor to continue.');
        return;
      }

      const result = await resolver.resolveSignIn(assertion);
      setResolver(null);
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
      if (isPhoneFactor) {
        // Existing phone MFA is accepted only as a one-time migration step.
        // The user must enroll TOTP and complete a fresh TOTP sign-in before owner access.
        const session = await multiFactor(result.user).getSession();
        const secret = await TotpMultiFactorGenerator.generateSecret(session);
        setEnrollmentUser(result.user);
        setTotpSecret(secret);
        setEnrollmentCode('');
        setVerificationCode('');
        setPhoneVerificationId(null);
        setError('Phone verification was used only to migrate this account. Set up an authenticator app; SMS cannot complete administrator sign-in.');
        return;
      }
      await finishOwnerSignIn(result.user);
    } catch (err) {
      setError(mapSafeAuthError(err));
    } finally {
      setMfaBusy(false);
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
          <span>Restricted to verified site administrator Google authentication with a supported second factor.</span>
        </div>

        {enrollmentUser && totpSecret && (
          <div className="space-y-4 rounded-md border border-slate-200 dark:border-slate-700 p-4">
            <div>
              <h2 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                Set up an authenticator app
              </h2>
              <p className="mt-1 text-xs text-[#687386] dark:text-slate-300">
                Add a new account in Google Authenticator, Microsoft Authenticator, or another TOTP app. Choose manual setup and enter this key.
              </p>
            </div>
            <div className="rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[#687386] dark:text-slate-400">
                Setup key — keep this private
              </div>
              <code className="mt-2 block break-all select-all text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                {totpSecret.secretKey}
              </code>
              <button
                type="button"
                onClick={() => void navigator.clipboard?.writeText(totpSecret.secretKey)}
                className="mt-2 text-xs font-semibold text-[var(--brand-accent)]"
              >
                Copy setup key
              </button>
            </div>
            <label className="block text-xs font-semibold text-[#687386] dark:text-slate-300">
              Six-digit code from your authenticator app
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={enrollmentCode}
                onChange={(event) => setEnrollmentCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                className="mt-1.5 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071021] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <button
              type="button"
              disabled={mfaBusy || enrollmentCode.trim().length !== 6}
              onClick={() => void handleEnrollTotp()}
              className="w-full rounded-md px-4 py-2.5 text-sm font-semibold text-white bg-[var(--brand-accent)] disabled:opacity-60"
            >
              {mfaBusy ? 'Enrolling authenticator…' : 'Enable MFA and continue'}
            </button>
          </div>
        )}

        {resolver && (
          <div className="space-y-4 rounded-md border border-slate-200 dark:border-slate-700 p-4">
            <div>
              <h2 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                Additional verification required
              </h2>
              <p className="mt-1 text-xs text-[#687386] dark:text-slate-300">
                Choose an enrolled factor and enter its six-digit verification code.
              </p>
            </div>

            {resolver.hints.some((hint) => hint.factorId === TotpMultiFactorGenerator.FACTOR_ID || hint.factorId === PhoneMultiFactorGenerator.FACTOR_ID) ? (
            <div className="space-y-2">
              {resolver.hints.filter((hint) => hint.factorId === TotpMultiFactorGenerator.FACTOR_ID || hint.factorId === PhoneMultiFactorGenerator.FACTOR_ID).map((hint) => (
                <button
                  key={hint.uid}
                  type="button"
                  onClick={() => {
                    setSelectedFactorUid(hint.uid);
                    setVerificationCode('');
                    setPhoneVerificationId(null);
                    setError(null);
                  }}
                  className={`w-full rounded-md border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    selectedFactorUid === hint.uid
                      ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)]/10 text-[var(--brand-primary)] dark:text-white'
                      : 'border-slate-200 dark:border-slate-700 text-[#687386] dark:text-slate-300'
                  }`}
                >
                  {hint.factorId === TotpMultiFactorGenerator.FACTOR_ID
                    ? hint.displayName || 'Authenticator app'
                    : hint.factorId === PhoneMultiFactorGenerator.FACTOR_ID
                      ? hint.displayName || 'Phone verification'
                      : 'Unsupported enrolled factor'}
                </button>
              ))}
            </div>
            ) : (
              <p className="text-xs text-rose-600">No supported second factor is enrolled. Contact the site owner to recover account access.</p>
            )}

            {isPhoneFactor && !phoneVerificationId && (
              <button
                type="button"
                disabled={mfaBusy}
                onClick={() => void handleSendPhoneCode()}
                className="w-full rounded-md px-4 py-2.5 text-sm font-semibold text-white bg-[var(--brand-accent)] disabled:opacity-60"
              >
                {mfaBusy ? 'Sending code…' : 'Send SMS verification code'}
              </button>
            )}

            {(isTotpFactor || (isPhoneFactor && phoneVerificationId)) && (
              <div className="space-y-3">
                {isPhoneFactor && (
                  <p className="text-xs text-[#687386] dark:text-slate-300">
                    A verification code was sent to your enrolled phone.
                  </p>
                )}
                <label className="block text-xs font-semibold text-[#687386] dark:text-slate-300">
                  Six-digit verification code
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={verificationCode}
                    onChange={(event) =>
                      setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    className="mt-1.5 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071021] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <button
                  type="button"
                  disabled={mfaBusy || verificationCode.trim().length !== 6}
                  onClick={() => void handleVerifySecondFactor()}
                  className="w-full rounded-md px-4 py-2.5 text-sm font-semibold text-white bg-[var(--brand-accent)] disabled:opacity-60"
                >
                  {mfaBusy ? 'Verifying…' : 'Verify and continue'}
                </button>
              </div>
            )}
            <div id="admin-mfa-recaptcha" />
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {!resolver && !enrollmentUser && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 min-h-[46px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 disabled:opacity-60 rounded-md transition-opacity"
          >
            <span>{loading ? 'Verifying Credentials...' : 'Sign In with Google'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
