import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, FileSpreadsheet, PlusCircle, QrCode, RotateCcw, ShieldOff } from 'lucide-react';
import { api } from '../lib/api';
import { Badge } from '../components/Ui';

export function CertificatesAdminPage() {
  const [recipientName, setRecipientName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  const [generated, setGenerated] = useState<any>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [registry, setRegistry] = useState<{ storage: any; records: any[] } | null>(null);

  const load = async () => {
    const res = await api<{ storage: any; records: any[] }>('/certificates');
    setRegistry(res);
  };

  useEffect(() => {
    load();
  }, []);

  const buildQr = async (url: string) => {
    const dataUrl = await QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      color: { dark: '#0F2747', light: '#FFFFFF' },
    });
    setQrDataUrl(dataUrl);
  };

  const onGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api('/certificates/generate', {
        method: 'POST',
        body: JSON.stringify({ recipientName, startDate, endDate }),
      });
      setGenerated(res);
      await buildQr(res.verifyUrl);
      await load();
    } catch (err: any) {
      setError(err.message || 'Failed to generate certificate record.');
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (label: string, val: string) => {
    await navigator.clipboard.writeText(val);
    setCopied(label);
    setTimeout(() => setCopied(''), 1800);
  };

  const downloadQr = () => {
    if (!qrDataUrl || !generated) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `${generated.certificateId}_QR.png`;
    a.click();
  };

  const toggleStatus = async (id: string, current: string) => {
    const next = current === 'ACTIVE' ? 'REVOKED' : 'ACTIVE';
    await api(`/certificates/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    if (generated?.id === id) {
      setGenerated((g: any) => ({ ...g, status: next }));
    }
    load();
  };

  const resetForm = () => {
    setGenerated(null);
    setQrDataUrl('');
    setRecipientName('');
    setStartDate('');
    setEndDate('');
    setError('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
            Digital Certificate Verification System
          </div>
          <h1 className="text-2xl font-bold text-sr-navy mt-1">
            Certificate ID &amp; QR Generator
          </h1>
          <p className="text-sm text-sr-muted mt-1">
            Generate unique certificate identifiers and QR codes backed by your central Excel registry.
          </p>
        </div>
        {registry?.storage && (
          <div className="inline-flex items-center gap-2 text-xs font-semibold bg-white border border-sr-line px-3.5 py-2 rounded-xl text-sr-navy">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>
              Storage: {registry.storage.mode === 'google_drive_xlsx' ? 'Google Drive .xlsx' : registry.storage.localPath}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form */}
        <div className="card p-6 space-y-4">
          <h2 className="font-bold text-sr-navy">Register New Certificate</h2>
          <form onSubmit={onGenerate} className="space-y-4">
            <div>
              <label className="label" htmlFor="recName">Recipient Full Name</label>
              <input
                id="recName"
                className="input"
                placeholder="e.g. Ananya R."
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="sDate">Certificate Start Date</label>
                <input
                  id="sDate"
                  type="date"
                  className="input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="eDate">Certificate End Date</label>
                <input
                  id="eDate"
                  type="date"
                  className="input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </div>
            </div>

            {error && (
              <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                {error}
              </div>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
              <QrCode className="w-4 h-4" />
              {busy ? 'Saving to Excel & Generating...' : 'GENERATE CERTIFICATE ID & QR'}
            </button>
          </form>
        </div>

        {/* Generated Result */}
        <div className="card p-6">
          {!generated ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10 text-sr-muted text-sm">
              <QrCode className="w-10 h-10 text-sr-line mb-2" />
              Fill in recipient details and click <b>GENERATE CERTIFICATE ID &amp; QR</b>.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                  Saved to Spreadsheet (#{generated.serialNumber})
                </span>
                <Badge status={generated.status} />
              </div>

              <div className="flex flex-col sm:flex-row gap-5 items-center">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt={`QR for ${generated.certificateId}`}
                    className="w-36 h-36 rounded-xl border border-sr-line p-1.5 bg-white shrink-0"
                  />
                )}
                <div className="space-y-1.5 text-xs flex-1 min-w-0">
                  <div><span className="text-sr-muted">Recipient:</span> <b className="text-sr-navy">{generated.recipientName}</b></div>
                  <div><span className="text-sr-muted">Period:</span> <b>{generated.startDate}</b> &rarr; <b>{generated.endDate}</b></div>
                  <div><span className="text-sr-muted">Certificate ID:</span> <b className="font-mono text-sr-blue">{generated.certificateId}</b></div>
                  <div><span className="text-sr-muted">Verification Code:</span> <b className="font-mono text-sr-navy">{generated.verificationCode}</b></div>
                  <div><span className="text-sr-muted">Generated Date:</span> <b>{generated.generatedDate}</b></div>
                  <div className="truncate"><span className="text-sr-muted">QR URL:</span> <a href={`/verify/${generated.certificateId}`} target="_blank" rel="noreferrer" className="text-sr-blue underline">{generated.verifyUrl}</a></div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-sr-line">
                <button onClick={() => copyText('Certificate ID', generated.certificateId)} className="btn-secondary text-xs">
                  <Copy className="w-3.5 h-3.5" /> {copied === 'Certificate ID' ? 'Copied!' : 'Copy Certificate ID'}
                </button>
                <button onClick={() => copyText('Verification Code', generated.verificationCode)} className="btn-secondary text-xs">
                  <Copy className="w-3.5 h-3.5" /> {copied === 'Verification Code' ? 'Copied!' : 'Copy Verification Code'}
                </button>
                <button onClick={downloadQr} className="btn-primary text-xs">
                  <Download className="w-3.5 h-3.5" /> Download QR Code
                </button>
                <button onClick={resetForm} className="btn-secondary text-xs">
                  <PlusCircle className="w-3.5 h-3.5" /> Generate Another Record
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Registry Table */}
      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-sr-line flex items-center justify-between">
          <h2 className="font-bold text-sr-navy">Registered Certificates ({registry?.records.length || 0})</h2>
          <a href="/verify" target="_blank" rel="noreferrer" className="text-xs font-semibold text-sr-blue hover:underline">
            Open Public Verification Page &rarr;
          </a>
        </div>
        {!registry || registry.records.length === 0 ? (
          <div className="p-6 text-xs text-sr-muted">No certificates registered yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-sr-soft uppercase text-sr-muted">
                <tr>
                  <th className="text-left px-4 py-3">S.No</th>
                  <th className="text-left px-4 py-3">Certificate ID</th>
                  <th className="text-left px-4 py-3">Verification Code</th>
                  <th className="text-left px-4 py-3">Recipient</th>
                  <th className="text-left px-4 py-3">Dates</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sr-line">
                {registry.records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono">{r.serialNumber}</td>
                    <td className="px-4 py-3 font-mono font-bold text-sr-blue">
                      <a href={`/verify/${r.certificateId}`} target="_blank" rel="noreferrer" className="hover:underline">
                        {r.certificateId}
                      </a>
                    </td>
                    <td className="px-4 py-3 font-mono">{r.verificationCode}</td>
                    <td className="px-4 py-3 font-semibold text-sr-navy">{r.recipientName}</td>
                    <td className="px-4 py-3 text-sr-muted">{r.startDate} &rarr; {r.endDate}</td>
                    <td className="px-4 py-3"><Badge status={r.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => toggleStatus(r.id, r.status)}
                        className={`inline-flex items-center gap-1 font-semibold ${r.status === 'ACTIVE' ? 'text-rose-700 hover:underline' : 'text-emerald-700 hover:underline'}`}
                      >
                        {r.status === 'ACTIVE' ? (
                          <><ShieldOff className="w-3.5 h-3.5" /> Revoke</>
                        ) : (
                          <><RotateCcw className="w-3.5 h-3.5" /> Restore</>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
