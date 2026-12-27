import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import jsQR from 'jsqr';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { CheckCircle2, FileUp, Search, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../lib/api';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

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

const CERT_ID_REGEX = /\b(SR-\d{4}-\d{4,8}|SRV-[A-Z0-9]{4}-[A-Z0-9]{4})\b/i;

function extractIdentifier(raw: string): string | null {
  const text = (raw || '').trim();
  if (!text) return null;
  const match = text.match(CERT_ID_REGEX);
  if (match) return match[1].toUpperCase();
  if (text.includes('/verify/')) {
    const tail = text.split('/verify/').pop()?.split(/[?#]/)[0]?.trim();
    if (tail) return tail.toUpperCase();
  }
  return null;
}

function scanCanvasForQr(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const code = jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return code?.data || null;
}

async function scanImageFile(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load image file.'));
      el.src = url;
    });

    // Try native size first, then scaled down if very large
    for (const maxDim of [Math.max(img.width, img.height), 1400, 900]) {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const qr = scanCanvasForQr(canvas);
      if (qr) {
        return extractIdentifier(qr) || qr.trim();
      }
    }
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function scanPdfFile(file: File): Promise<string | null> {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;

  // 1. Check embedded text on pages 1-2 first
  const pagesToCheck = Math.min(pdf.numPages, 2);
  for (let p = 1; p <= pagesToCheck; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const text = content.items.map((it: any) => it.str || '').join(' ');
    const found = extractIdentifier(text);
    if (found) return found;
  }

  // 2. Render page 1 to canvas and scan QR code
  const page = await pdf.getPage(1);
  for (const scale of [2.0, 1.2]) {
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    const qr = scanCanvasForQr(canvas);
    if (qr) {
      return extractIdentifier(qr) || qr.trim();
    }
  }
  return null;
}

export function VerifyCertificatePage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState(code || '');
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanNote, setScanNote] = useState('');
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
    setScanNote('');
    if (trimmed !== code) {
      navigate(`/verify/${encodeURIComponent(trimmed)}`);
    } else {
      runVerify(trimmed);
    }
  };

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setError('');
    setResult(null);
    setScanNote(`Scanning ${file.name}...`);
    setLoading(true);
    try {
      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const isImg =
        file.type.startsWith('image/') ||
        /\.(png|jpe?g|webp)$/i.test(file.name);

      if (!isPdf && !isImg) {
        throw new Error('Please upload a PNG, JPEG, WEBP, or PDF certificate file.');
      }

      const detected = isPdf
        ? await scanPdfFile(file)
        : await scanImageFile(file);

      if (!detected) {
        setScanNote('');
        throw new Error(
          'Could not detect a Standalone Robotics QR code or Certificate ID in this file. Please enter the Certificate ID manually.',
        );
      }

      setQuery(detected);
      setScanNote(`Detected ${detected} from ${file.name} — verifying against registry...`);
      await runVerify(detected);
    } catch (err: any) {
      setError(err.message || 'Could not scan certificate file.');
      setLoading(false);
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

        <div className="card p-6 space-y-5">
          <form onSubmit={onSubmit} className="space-y-4">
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

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-sr-line" />
            <span className="shrink mx-3 text-[11px] font-bold uppercase tracking-wider text-sr-muted">
              Or Upload Certificate File
            </span>
            <div className="flex-grow border-t border-sr-line" />
          </div>

          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className="flex flex-col items-center justify-center border-2 border-dashed border-sr-line hover:border-sr-blue bg-sr-soft/60 hover:bg-sr-tint/30 rounded-2xl p-6 cursor-pointer transition text-center"
          >
            <FileUp className="w-7 h-7 text-sr-blue mb-2" />
            <span className="text-sm font-semibold text-sr-navy">
              Upload Certificate (PNG, JPEG, WEBP, or PDF)
            </span>
            <span className="text-xs text-sr-muted mt-0.5">
              Click to browse or drag &amp; drop — scans QR code &amp; Certificate ID automatically
            </span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf"
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>

          {scanNote && (
            <div className="text-xs font-semibold text-sr-blue bg-sr-tint/60 border border-sr-blue/20 rounded-xl px-3.5 py-2.5">
              {scanNote}
            </div>
          )}
        </div>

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
