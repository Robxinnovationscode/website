import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, ArrowRight } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';

const DEMO_ACCOUNTS = [
  { label: 'CEO (Jayvikram)', email: 'jayvikram@standalonerobotics.in' },
  { label: 'CTO (Kabelesh)', email: 'kabelesh@standalonerobotics.in' },
  { label: 'Robotics Eng. (Sarvesh)', email: 'sarvesh@standalonerobotics.in' },
  { label: 'Mentor (Dr. Karthik)', email: 'mentor@standalonerobotics.in' },
  { label: 'Intern (Ananya)', email: 'intern@standalonerobotics.in' },
  { label: 'Client (Apex Logistics)', email: 'client@example.com' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialToken = params.get('resetToken') || '';

  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>(
    initialToken ? 'reset' : 'login',
  );
  const [email, setEmail] = useState(
    import.meta.env.DEV ? 'jayvikram@standalonerobotics.in' : '',
  );
  const [password, setPassword] = useState(
    import.meta.env.DEV ? 'ChangeMe@2026' : '',
  );
  const [resetToken, setResetToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const session = await login(email, password);
        navigate(session.redirectTo || '/employee', { replace: true });
      } else if (mode === 'forgot') {
        const res = await api<{ message: string }>('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setInfo(res.message);
      } else {
        const res = await api<{ message: string }>('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken, newPassword }),
        });
        setInfo(res.message);
        setMode('login');
      }
    } catch (err: any) {
      setError(err.message || 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-sr-navy flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-sr-line">
        <div className="bg-gradient-to-br from-sr-navy to-sr-blue px-8 py-7 text-white">
          <div className="text-[11px] font-bold tracking-[0.22em] text-sr-amber uppercase">
            Standalone Robotics Pvt. Ltd.
          </div>
          <h1 className="text-2xl font-bold mt-2">
            {mode === 'login'
              ? 'Platform Sign In'
              : mode === 'forgot'
              ? 'Reset Password'
              : 'Set New Password'}
          </h1>
          <p className="text-xs text-slate-200 mt-1">
            Connected workspace for leadership, engineering teams, interns, mentors, and clients.
          </p>
        </div>

        <form onSubmit={onSubmit} className="p-8 space-y-4">
          {mode !== 'reset' && (
            <div>
              <label className="label" htmlFor="email">Company / Registered Email</label>
              <input
                id="email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </div>
          )}

          {mode === 'login' && (
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          )}

          {mode === 'reset' && (
            <>
              <div>
                <label className="label">Reset Token</label>
                <input
                  className="input font-mono text-xs"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label">New Password (min 8 characters)</label>
                <input
                  type="password"
                  minLength={8}
                  className="input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          {error && (
            <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}
          {info && (
            <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
              {info}
            </div>
          )}

          <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>
            <Lock className="w-4 h-4" />
            {busy
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In to Workspace'
              : mode === 'forgot'
              ? 'Send Reset Link'
              : 'Update Password'}
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="flex justify-between text-xs pt-1">
            {mode === 'login' ? (
              <button type="button" onClick={() => setMode('forgot')} className="text-sr-blue hover:underline">
                Forgot password?
              </button>
            ) : (
              <button type="button" onClick={() => setMode('login')} className="text-sr-blue hover:underline">
                &larr; Back to sign in
              </button>
            )}
            {mode === 'forgot' && (
              <button type="button" onClick={() => setMode('reset')} className="text-sr-muted hover:underline">
                Have a token?
              </button>
            )}
          </div>

          {import.meta.env.DEV && mode === 'login' && (
            <div className="pt-4 border-t border-sr-line">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sr-muted mb-2">
                Local Dev Quick-Fill (Dev build only)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {DEMO_ACCOUNTS.map((a) => (
                  <button
                    key={a.email}
                    type="button"
                    onClick={() => {
                      setEmail(a.email);
                      setPassword('ChangeMe@2026');
                    }}
                    className="text-left text-[11px] px-2.5 py-1.5 rounded-lg border border-sr-line hover:bg-sr-tint hover:border-sr-blue text-sr-navy font-medium transition truncate"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-300">
        <span>CIN U28299TN2026PTC197520 &middot; PSG STEP E-Lab, Coimbatore</span>
        <a href="/" className="text-sr-amber hover:underline font-semibold">
          &larr; Back to Public Website
        </a>
      </div>
    </div>
  );
}
