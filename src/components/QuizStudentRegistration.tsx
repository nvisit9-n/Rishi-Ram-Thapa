import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  getMultiFactorResolver,
  onAuthStateChanged,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
  signInWithPopup,
  TotpMultiFactorGenerator,
  type MultiFactorError,
  type MultiFactorResolver,
} from 'firebase/auth';
import { ArrowRight, LockKeyhole, LogIn } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { fetchQuizStudentProfile, saveQuizStudentProfile, QuizStudentProfile } from '../services/apiClient';

export function QuizStudentRegistration({ onReady }: { onReady: (profile: QuizStudentProfile) => void }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null);
  const [selectedFactorUid, setSelectedFactorUid] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [phoneVerificationId, setPhoneVerificationId] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const [form, setForm] = useState({ fullName: auth.currentUser?.displayName || '', mobile: '', email: auth.currentUser?.email || '', province: '', district: '', municipality: '' });

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setLoading(false);
        return;
      }
      setForm((prev) => ({
        ...prev,
        fullName: prev.fullName || user.displayName || '',
        email: prev.email || user.email || '',
      }));
      setLoading(true);
      void fetchQuizStudentProfile().then((result) => {
        if (!active) return;
        if (result.ok && result.profile?.profileComplete) onReady(result.profile);
        else if (!result.ok && result.status !== 401) setError(result.error);
        setLoading(false);
      });
    });
    return () => { active = false; unsubscribe(); };
  }, [onReady]);

  useEffect(() => () => {
    recaptchaRef.current?.clear();
    recaptchaRef.current = null;
  }, []);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
      const messages: Record<string, string> = {
        'auth/popup-blocked': 'Browser ले sign-in popup रोक्यो। Address bar बाट popup अनुमति दिएर फेरि प्रयास गर्नुहोस्।',
        'auth/popup-closed-by-user': 'Google sign-in popup बन्द भयो। फेरि Continue with Google थिच्नुहोस्।',
        'auth/cancelled-popup-request': 'अर्को sign-in popup पहिले नै खुलिरहेको छ। केहीबेरपछि फेरि प्रयास गर्नुहोस्।',
        'auth/unauthorized-domain': 'यो Preview domain Firebase Authentication को Authorized domains सूचीमा छैन। Firebase Console मा यो domain थप्नुपर्छ।',
        'auth/operation-not-allowed': 'Firebase मा Google sign-in provider enable गरिएको छैन।',
        'auth/network-request-failed': 'Network वा browser extension का कारण Google sign-in request रोकियो। Network जाँचेर फेरि प्रयास गर्नुहोस्।',
        'auth/too-many-requests': 'धेरै पटक प्रयास भएकाले अस्थायी रोक लगाइएको छ। केहीबेरपछि फेरि प्रयास गर्नुहोस्।',
      };
      if (code === 'auth/multi-factor-auth-required') {
        try {
          const nextResolver = getMultiFactorResolver(auth, err as MultiFactorError);
          setResolver(nextResolver);
          setSelectedFactorUid(
            (nextResolver.hints.find((hint) => hint.factorId === TotpMultiFactorGenerator.FACTOR_ID) || nextResolver.hints[0])?.uid || ''
          );
          setVerificationCode('');
          setPhoneVerificationId(null);
          setError('यो Google account मा थप सुरक्षा प्रमाणीकरण आवश्यक छ। आफ्नो दर्ता गरिएको authenticator app को code प्रयोग गर्नुहोस्।');
        } catch {
          setError('थप सुरक्षा प्रमाणीकरण सुरु गर्न सकिएन। फेरि Google sign-in प्रयास गर्नुहोस्।');
        }
      } else {
        setError(messages[code] || `Google sign-in असफल भयो (${code || 'unknown-error'}). Browser Console मा Firebase error code हेर्नुहोस्।`);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const selectedHint = resolver?.hints.find((hint) => hint.uid === selectedFactorUid) || null;
  const isTotpFactor = selectedHint?.factorId === TotpMultiFactorGenerator.FACTOR_ID;
  const isPhoneFactor = selectedHint?.factorId === PhoneMultiFactorGenerator.FACTOR_ID;

  const sendPhoneCode = async () => {
    if (!resolver || !selectedHint || !isPhoneFactor) return;
    setError('');
    setMfaBusy(true);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, 'student-mfa-recaptcha', { size: 'invisible' });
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
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
      setError(`SMS code पठाउन सकिएन (${code || 'verification-failed'}). केहीबेरपछि फेरि प्रयास गर्नुहोस्।`);
    } finally {
      setMfaBusy(false);
    }
  };

  const verifySecondFactor = async () => {
    if (!resolver || !selectedHint || verificationCode.trim().length !== 6) return;
    setError('');
    setMfaBusy(true);
    try {
      let assertion;
      if (isTotpFactor) {
        assertion = TotpMultiFactorGenerator.assertionForSignIn(selectedHint.uid, verificationCode.trim());
      } else if (isPhoneFactor && phoneVerificationId) {
        const credential = PhoneAuthProvider.credential(phoneVerificationId, verificationCode.trim());
        assertion = PhoneMultiFactorGenerator.assertion(credential);
      } else {
        setError('यो account को दोस्रो प्रमाणीकरण विधि समर्थित छैन।');
        return;
      }
      await resolver.resolveSignIn(assertion);
      setResolver(null);
      setVerificationCode('');
      setPhoneVerificationId(null);
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
      setError('');
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
      setError(code === 'auth/invalid-verification-code'
        ? 'Verification code मिलेन। नयाँ ६-अङ्कको code राख्नुहोस्।'
        : `थप प्रमाणीकरण असफल भयो (${code || 'verification-failed'}). फेरि प्रयास गर्नुहोस्।`);
    } finally {
      setMfaBusy(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const result = await saveQuizStudentProfile(form);
      if (result.ok) onReady(result.profile);
      else setError(result.error);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Checking student registration…</p>;

  if (!auth.currentUser && !resolver) return (
    <section className="p-6 sm:p-8 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-5" style={{ borderRadius: 'var(--radius-card)' }}>
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-lg bg-[var(--brand-accent)]/10 text-[var(--brand-accent)] flex items-center justify-center shrink-0">
          <LockKeyhole className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-[var(--brand-primary)] dark:text-white">विद्यार्थी विवरण दर्ता</h2>
          <p className="text-sm mt-1 text-[#64748B] dark:text-slate-300">MCQ अभ्यास गर्नुअघि आफ्नो Google account बाट sign in गर्नुहोस्। त्यसपछि नाम, मोबाइल नम्बर र ठेगाना दर्ता गर्न सक्नुहुन्छ।</p>
        </div>
      </div>
      <button type="button" onClick={() => void handleSignIn()} disabled={signingIn} className="inline-flex w-full sm:w-auto items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-md bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-60">
        <LogIn className="w-4 h-4" aria-hidden="true" />
        {signingIn ? 'Signing in…' : 'Continue with Google'}
        {!signingIn && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
      </button>
      <p className="text-xs text-[#64748B] dark:text-slate-400">तपाईंको account MCQ नतिजा र दर्ता विवरण सुरक्षित राख्न प्रयोग हुन्छ। विवरण सार्वजनिक गरिने छैन।</p>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <p className="text-xs text-[#64748B] dark:text-slate-400">पहिले नै sign in गर्नुभएको छ? पेज refresh गरेर जारी राख्नुहोस्।</p>
    </section>
  );

  if (!auth.currentUser && resolver) return (
    <section className="p-6 sm:p-8 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-5" style={{ borderRadius: 'var(--radius-card)' }}>
      <div>
        <h2 className="text-xl font-bold text-[var(--brand-primary)] dark:text-white">थप सुरक्षा प्रमाणीकरण</h2>
        <p className="text-sm mt-1 text-[#64748B] dark:text-slate-300">यो Google account मा पहिले नै दोस्रो सुरक्षा तह सक्रिय छ। आफ्नो दर्ता गरिएको authenticator app वा phone verification प्रयोग गर्नुहोस्।</p>
      </div>
      <div className="space-y-2">
        {resolver.hints.filter((hint) => hint.factorId === TotpMultiFactorGenerator.FACTOR_ID || hint.factorId === PhoneMultiFactorGenerator.FACTOR_ID).map((hint) => (
          <button key={hint.uid} type="button" onClick={() => { setSelectedFactorUid(hint.uid); setVerificationCode(''); setPhoneVerificationId(null); setError(''); }} className={`w-full rounded-md border px-3 py-2.5 text-left text-sm ${selectedFactorUid === hint.uid ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)]/10' : 'border-slate-200 dark:border-slate-700'}`}>
            {hint.factorId === TotpMultiFactorGenerator.FACTOR_ID ? (hint.displayName || 'Authenticator app') : (hint.displayName || 'Phone verification')}
          </button>
        ))}
      </div>
      {isPhoneFactor && !phoneVerificationId && <button type="button" disabled={mfaBusy} onClick={() => void sendPhoneCode()} className="w-full px-4 py-2.5 rounded-md bg-[var(--brand-accent)] text-white text-sm font-semibold disabled:opacity-60">{mfaBusy ? 'SMS पठाउँदै…' : 'Send SMS verification code'}</button>}
      {(isTotpFactor || (isPhoneFactor && phoneVerificationId)) && <div className="space-y-3">
        {isPhoneFactor && <p className="text-xs text-[#64748B]">दर्ता गरिएको phone मा आएको code राख्नुहोस्।</p>}
        <label className="block text-xs font-semibold">६-अङ्कको verification code<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={verificationCode} onChange={(event) => setVerificationCode(event.target.value.replace(/\\D/g, '').slice(0, 6))} className="mt-1.5 w-full rounded-md border bg-white dark:bg-[#071021] px-3 py-2.5 text-sm" /></label>
        <button type="button" disabled={mfaBusy || verificationCode.trim().length !== 6} onClick={() => void verifySecondFactor()} className="w-full px-4 py-2.5 rounded-md bg-[var(--brand-accent)] text-white text-sm font-semibold disabled:opacity-60">{mfaBusy ? 'जाँच हुँदैछ…' : 'Verify & continue'}</button>
      </div>}
      <div id="student-mfa-recaptcha" />
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </section>
  );

  return <div className="p-6 sm:p-8 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-5" style={{ borderRadius: 'var(--radius-card)' }}>
    <div><h2 className="text-xl font-bold text-[var(--brand-primary)] dark:text-white">विद्यार्थी विवरण दर्ता</h2><p className="mt-1 text-sm text-[#64748B] dark:text-slate-400">MCQ अभ्यास सुरु गर्नुअघि आफ्नो विवरण भर्नुहोस्। तपाईंको विवरण सार्वजनिक गरिने छैन।</p></div>
    <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {([['fullName','पूरा नाम','text'],['mobile','मोबाइल नम्बर','tel'],['email','इमेल','email'],['district','जिल्ला','text'],['municipality','नगरपालिका / गाउँपालिका','text']] as const).map(([key,label,type]) => <label key={key} className="space-y-1.5 text-xs font-semibold"><span>{label} *</span><input required type={type} value={form[key]} onChange={e => setForm(prev => ({...prev,[key]:e.target.value}))} className="w-full px-3 py-2.5 rounded-md border bg-white dark:bg-[#071021] text-sm" /></label>)}
      <label className="space-y-1.5 text-xs font-semibold"><span>प्रदेश *</span><select required value={form.province} onChange={e => setForm(prev => ({...prev,province:e.target.value}))} className="w-full px-3 py-2.5 rounded-md border bg-white dark:bg-[#071021] text-sm"><option value="">प्रदेश छान्नुहोस्</option>{['Koshi','Madhesh','Bagmati','Gandaki','Lumbini','Karnali','Sudurpashchim'].map(p => <option key={p} value={p}>{p}</option>)}</select></label>
      {error && <p role="alert" className="sm:col-span-2 text-sm text-red-600">{error}</p>}
      <div className="sm:col-span-2 flex items-center justify-between gap-3 flex-wrap"><p className="text-[11px] text-slate-500">यी विवरण तपाईंको account सँग जोडिन्छन् र admin ले मात्र व्यवस्थापन गर्न सक्छ।</p><button disabled={saving} type="submit" className="px-5 py-2.5 rounded-md bg-[var(--brand-accent)] text-white text-sm font-semibold disabled:opacity-60">{saving ? 'Saving…' : 'Save details & continue'}</button></div>
    </form>
  </div>;
}
