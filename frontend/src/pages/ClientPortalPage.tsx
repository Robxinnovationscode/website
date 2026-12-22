import React, { useEffect, useState } from 'react';
import { Download, KeyRound, MessageSquare } from 'lucide-react';
import { api, downloadUrl, fmtDate, fmtDateTime } from '../lib/api';
import { Badge, ProgressBar } from '../components/Ui';

export function ClientPortalPage() {
  const [data, setData] = useState<any>(null);
  const [code, setCode] = useState('');
  const [fbText, setFbText] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  const load = () => api('/clients/portal').then(setData);
  useEffect(() => {
    load();
  }, []);

  const joinProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/clients/join-project', { method: 'POST', body: JSON.stringify({ code }) });
      setCode('');
      setMsg('Project linked to your client account.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const sendFeedback = async (projectId: string) => {
    const message = fbText[projectId]?.trim();
    if (!message) return;
    await api('/clients/feedback', { method: 'POST', body: JSON.stringify({ projectId, message }) });
    setFbText((prev) => ({ ...prev, [projectId]: '' }));
    setMsg('Feedback sent to the Standalone Robotics project team.');
    load();
  };

  if (!data) return <div className="p-8 text-sm text-sr-muted">Loading client portal...</div>;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
          Module 08 &middot; Client Portal
        </div>
        <h1 className="text-2xl font-bold text-sr-navy mt-1">
          {data.client ? `${data.client.companyName} — Project Portal` : 'Client Project Portal'}
        </h1>
        <p className="text-sm text-sr-muted mt-1">
          Approved project progress, milestone schedules, deliverables, and feedback.
        </p>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      <div className="card p-5">
        <h2 className="font-bold text-sr-navy mb-2 flex items-center gap-2 text-sm">
          <KeyRound className="w-4 h-4 text-sr-blue" /> Redeem Project Invitation Code
        </h2>
        <form onSubmit={joinProject} className="flex flex-wrap gap-3">
          <input className="input max-w-xs font-mono uppercase" placeholder="e.g. SR-CLI-XXXX" value={code} onChange={(e) => setCode(e.target.value)} required />
          <button type="submit" className="btn-primary">Join Project</button>
        </form>
      </div>

      {data.projects.length === 0 ? (
        <div className="card p-8 text-sm text-sr-muted">No client projects linked yet.</div>
      ) : (
        data.projects.map((item: any) => {
          const p = item.project;
          if (!p) return null;
          return (
            <div key={item.clientProjectId} className="card p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-mono font-bold text-sr-blue">{p.projectCode}</div>
                  <h2 className="text-xl font-bold text-sr-navy">{p.title}</h2>
                  <p className="text-xs text-sr-muted mt-1">{item.scope || p.description}</p>
                </div>
                <Badge status={p.status} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-3 border-t border-sr-line">
                <div><span className="text-sr-muted">Project Manager:</span> <b>{p.manager?.fullName || 'Assigned'}</b></div>
                <div><span className="text-sr-muted">Target Delivery:</span> <b>{fmtDate(p.targetDate)}</b></div>
                <div><ProgressBar percent={p.progressPercent} /></div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-sr-muted mb-2">Development Lifecycle</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {p.stages.map((s: any) => (
                    <div key={s.stageOrder} className="border border-sr-line rounded-xl p-2.5 bg-sr-soft/50 text-xs">
                      <div className="font-bold text-sr-blue">0{s.stageOrder}</div>
                      <div className="font-semibold text-sr-navy">{s.name}</div>
                      <div className="mt-1"><Badge status={s.status} /></div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-sr-muted mb-2">Approved Milestone Updates</h3>
                  <div className="space-y-2">
                    {item.approvedUpdates.length === 0 ? (
                      <div className="text-xs text-sr-muted">No approved updates published yet.</div>
                    ) : (
                      item.approvedUpdates.map((u: any) => (
                        <div key={u.id} className="border border-sr-line rounded-xl p-3 bg-white text-xs">
                          <div className="font-bold text-sr-navy">{u.title}</div>
                          <div className="text-sr-muted mt-1">{u.summary}</div>
                          <div className="text-[10px] text-slate-400 mt-1">{fmtDateTime(u.approvedAt || u.createdAt)}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-sr-muted">Shared Deliverables &amp; Feedback</h3>
                  {p.documents.map((d: any) => (
                    <div key={d.id} className="flex justify-between items-center border border-sr-line rounded-lg px-3 py-2 text-xs">
                      <span>{d.originalName}</span>
                      <a href={downloadUrl(`/documents/${d.id}/download`)} className="text-sr-blue font-semibold inline-flex items-center gap-1">
                        <Download className="w-3.5 h-3.5" /> Download
                      </a>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      className="input"
                      placeholder="Send project feedback..."
                      value={fbText[p.id] || ''}
                      onChange={(e) => setFbText((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    />
                    <button onClick={() => sendFeedback(p.id)} className="btn-primary text-xs shrink-0">
                      <MessageSquare className="w-3.5 h-3.5" /> Send
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
