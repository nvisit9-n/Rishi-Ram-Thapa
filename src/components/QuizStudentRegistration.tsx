import { FormEvent, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { fetchQuizStudentProfile, saveQuizStudentProfile, QuizStudentProfile } from '../services/apiClient';

export function QuizStudentRegistration({ onReady }: { onReady: (profile: QuizStudentProfile) => void }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ fullName: auth.currentUser?.displayName || '', mobile: '', email: auth.currentUser?.email || '', province: '', district: '', municipality: '' });
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) { setLoading(false); return; }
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
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError('');
    try { const result = await saveQuizStudentProfile(form); if (result.ok) onReady(result.profile); else setError(result.error); }
    finally { setSaving(false); }
  };
  if (loading) return <p className="text-sm text-slate-500">Checking student registration…</p>;
  if (!auth.currentUser) return <div className="p-6 border rounded-xl"><h2 className="font-bold">विद्यार्थी विवरण दर्ता</h2><p className="text-sm mt-2">MCQ अभ्यास गर्नुअघि वेबसाइटमा आफ्नो account बाट sign in गर्नुहोस्।</p></div>;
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