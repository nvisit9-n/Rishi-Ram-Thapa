import { useEffect, useState } from 'react';
import { fetchQuizPublishedResults, PublishedQuizResult } from '../services/apiClient';
export function StudentPublishedResults() {
  const [results,setResults]=useState<PublishedQuizResult[]>([]);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{let active=true;void fetchQuizPublishedResults().then(r=>{if(!active)return;if(r.ok)setResults(r.results);setLoading(false);});return()=>{active=false;};},[]);
  if(loading)return <p className="text-xs text-slate-500">Checking published results…</p>;
  return <section className="p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3"><div><h3 className="font-bold text-sm">My Published Results</h3><p className="text-xs text-slate-500">Only results published by the admin are shown here.</p></div>{results.length===0?<p className="text-xs text-slate-500">अहिलेसम्म तपाईंको कुनै नतिजा प्रकाशित भएको छैन।</p>:<div className="space-y-2">{results.map(r=><div key={r.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-900"><div><div className="text-xs font-semibold">{r.dayKey}</div><div className="text-[11px] text-slate-500">{new Date(r.submittedAt).toLocaleString()}</div></div><div className="text-right"><div className="text-sm font-bold tabular-nums">{r.score}/{r.total}</div><div className="text-[11px] text-slate-500">{r.accuracyPct}%</div></div></div>)}</div>}</section>;
}