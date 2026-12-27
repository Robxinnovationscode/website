import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Search, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../lib/api';

interface VerifyResult {
  status: 'VERIFIED' | 'REVOKED' | 'NOT_FOUND';
  message?: string;
  certificate?: {
    certificateId: string;
    recipientName: string;
    startDate: string;
    endDate: string;
    issuingOrganization: string;
    certificateStatus: string;
  };
}

export function VerifyCertificatePage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState(code || '');
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const runVerify = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await api<VerifyResult>(
        `/certificates/verify?q=${encodeURIComponent(trimmed)}`,
      );
      setResult(data);
    } catch (err: any) {
      setError(err.message || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (code) {
      setQuery(code);
      runVerify(code);
    }
  }, [code]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (trimmed !== code) {
      navigate(`/verify/${encodeURIComponent(trimmed)}`);
    } else {
      runVerify(trimmed);
    }
  };

  return (
    <div className="min-h-screen bg-sr-soft flex flex-col">
      <header className="bg-white border-b border-sr-line">
        <div className="max-w-5xl mx-auto px-5 py-4 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-2.5">
            <span className="text-xs font-extrabold tracking-[0.18em] text-sr-navy uppercase">
              Standalone Robotics
            </span>
          </a>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <a href="/" className="text-sr-muted hover:text-sr-navy">
              Public Website
            </a>
            <a href="/login" className="btn-secondary py-1.5 px-3 text-xs">
              Portal Login
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-5 py-12 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sr-tint text-sr-blue text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            Official Registry
          </div>
          <h1 className="text-3xl font-bold text-sr-navy tracking-tight">
            Certificate Verification Portal
          </h1>
          <p className="text-sm text-sr-muted">
            Verify the authenticity of certificates issued by Standalone Robotics.
          </p>
        </div>

        <form onSubmit={onSubmit} className="card p-6 space-y-4">
          <div>
            <label className="label" htmlFor="certQuery">
              Enter Certificate ID or Verification Code
            </label>
            <input
              id="certQuery"
              className="input font-mono uppercase text-base py-2.5"
              placeholder="e.g. SR-2026-000001 or SRV-8F3K-92LX"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-3 text-sm tracking-wide uppercase"
          >
            <Search className="w-4 h-4" />
            {loading ? 'Verifying...' : 'Verify Certificate'}
          </button>
        </form>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-4 text-xs font-semibold">
            {error}
          </div>
        )}

        {result && (
          <div className="card overflow-hidden">
            {result.status === 'VERIFIED' && (
              <div className="bg-emerald-600 text-white px-6 py-4 flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <div>
                  <div className="text-[11px] uppercase tracking-widest opacity-90">
                    Verification Result
                  </div>
                  <div className="text-lg font-bold">STATUS: VERIFIED</div>
                </div>
              </div>
            )}
            {result.status === 'REVOKED' && (
              <div className="bg-amber-600 text-white px-6 py-4 flex items-center gap-3">
                <ShieldAlert className="w-6 h-6 shrink-0" />
                <div>
                  <div className="text-[11px] uppercase tracking-widest opacity-90">
                    Verification Result
                  </div>
                  <div className="text-lg font-bold">STATUS: REVOKED</div>
                </div>
              </div>
            )}
            {result.status === 'NOT_FOUND' && (
              <div className="bg-rose-600 text-white px-6 py-4 flex items-center gap-3">
                <XCircle className="w-6 h-6 shrink-0" />
                <div>
                  <div className="text-[11px] uppercase tracking-widest opacity-90">
                    Verification Result
                  </div>
                  <div className="text-lg font-bold">STATUS: NOT FOUND</div>
                </div>
              </div>
            )}

            <div className="p-6">
              {result.certificate ? (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs font-semibold uppercase text-sr-muted">
                      Certificate ID
                    </dt>
                    <dd className="font-mono font-bold text-sr-navy mt-0.5">
                      {result.certificate.certificateId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase text-sr-muted">
                      Recipient Name
                    </dt>
                    <dd className="font-bold text-sr-navy mt-0.5">
                      {result.certificate.recipientName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase text-sr-muted">
                      Certificate Start Date
                    </dt>
                    <dd className="font-medium text-sr-ink mt-0.5">
                      {result.certificate.startDate}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase text-sr-muted">
                      Certificate End Date
                    </dt>
                    <dd className="font-medium text-sr-ink mt-0.5">
                      {result.certificate.endDate}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase text-sr-muted">
                      Issuing Organization
                    </dt>
                    <dd className="font-semibold text-sr-navy mt-0.5">
                      {result.certificate.issuingOrganization}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase text-sr-muted">
                      Certificate Status
                    </dt>
                    <dd className="font-bold text-sr-navy mt-0.5">
                      {result.certificate.certificateStatus}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-sr-muted">
                  {result.message ||
                    'No matching certificate record was found. Please check the Certificate ID or Verification Code and try again.'}
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="bg-sr-navy text-slate-300 text-xs text-center py-5 px-4">
        Standalone Robotics Pvt. Ltd. &middot; CIN U28299TN2026PTC197520 &middot; standalonerobotics.in
      </footer>
    </div>
  );
}
