import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api, fmtDateTime } from '../lib/api';
import { Badge } from '../components/Ui';

export function ApplicationStatusPage() {
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<any>(null);
  const [err, setErr] = useState('');

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setResult(null);
    try {
      const res = await api(`/applications/status?code=${encodeURIComponent(code)}&email=${encodeURIComponent(email)}`);
      setResult(res);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="min-h-screen bg-sr-soft flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-lg card p-8 space-y-5">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">Standalone Robotics Careers</div>
          <h1 className="text-2xl font-bold text-sr-navy mt-1">Track Application Status</h1>
          <p className="text-xs text-sr-muted mt-1">Enter your application reference ID (e.g. SR-APP-0001) and email.</p>
        </div>

        <form onSubmit={lookup} className="space-y-3">
          <div><label className="label">Reference ID</label><input className="input font-mono uppercase" value={code} onChange={(e) => setCode(e.target.value)} required /></div>
          <div><label className="label">Email</label><input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <button type="submit" className="btn-primary w-full"><Search className="w-4 h-4" /> Check Status</button>
        </form>

        {err && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">{err}</div>}

        {result && (
          <div className="border border-sr-line rounded-xl p-4 bg-sr-soft space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="font-mono font-bold text-sr-blue">{result.applicationCode}</span>
              <Badge status={result.status} />
            </div>
            <div className="text-sm font-bold text-sr-navy">{result.fullName}</div>
            <div className="text-sr-muted">Position: {result.position}</div>
            {result.interviewAt && <div className="text-sr-navy font-semibold">Interview: {fmtDateTime(result.interviewAt)}</div>}
            {result.hrNotes && <div className="bg-white border border-sr-line rounded-lg p-2.5">{result.hrNotes}</div>}
          </div>
        )}

        <div className="text-center text-xs">
          <Link to="/login" className="text-sr-blue hover:underline">Employee / Intern / Client Sign In &rarr;</Link>
        </div>
      </div>
    </div>
  );
}
