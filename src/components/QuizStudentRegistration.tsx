import { FormEvent, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { ArrowRight, LockKeyhole, LogIn } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { fetchQuizStudentProfile, saveQuizStudentProfile, QuizStudentProfile } from '../services/apiClient';

export function QuizStudentRegistration({ onReady }: { onReady: (profile: QuizStudentProfile) => void }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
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
      setError(messages[code] || `Google sign-in असफल भयो (${code || 'unknown-error'}). Browser Console मा Firebase error code हेर्नुहोस्।`);
    } finally {
      setSigningIn(false);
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

  if (!auth.currentUser) return (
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
