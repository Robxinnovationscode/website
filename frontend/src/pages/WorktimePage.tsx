import React, { useEffect, useState } from 'react';
import { Clock, FileCheck2, Pause, Play, Square } from 'lucide-react';
import { api, fmtDateTime } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Badge, KpiCard } from '../components/Ui';

function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
}

export function WorktimePage() {
  const { isAdminOrHr } = useAuth();
  const [summary, setSummary] = useState<any>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [adminSessions, setAdminSessions] = useState<any[]>([]);
  const [projectId, setProjectId] = useState('');
  const [reportForm, setReportForm] = useState({
    completedWork: '',
    blockers: '',
    plannedNext: '',
  });
  const [msg, setMsg] = useState('');

  const load = async () => {
    const [sum, rep, proj] = await Promise.all([
      api('/work-sessions/my'),
      api('/daily-reports'),
      api('/projects'),
    ]);
    setSummary(sum);
    setReports(rep);
    setProjects(proj);
    if (isAdminOrHr) {
      const adm = await api('/work-sessions/admin');
      setAdminSessions(adm);
    }
  };

  useEffect(() => {
    load();
  }, [isAdminOrHr]);

  const act = async (endpoint: string, body?: any) => {
    try {
      await api(`/work-sessions/${endpoint}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/daily-reports', {
      method: 'POST',
      body: JSON.stringify({ ...reportForm, projectId: projectId || undefined }),
    });
    setReportForm({ completedWork: '', blockers: '', plannedNext: '' });
    setMsg('Daily work report saved and synced to Excel.');
    load();
  };

  if (!summary) return <div className="p-8 text-sm text-sr-muted">Loading worktime &amp; daily reports...</div>;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
          Modules 02F &amp; 10 &middot; Worktime &amp; Daily Reports
        </div>
        <h1 className="text-2xl font-bold text-sr-navy mt-1">Work Sessions &amp; Daily Reports</h1>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="Today's Recorded Time" value={fmtDuration(summary.todaySeconds)} accent="blue" icon={<Clock className="w-5 h-5" />} />
        <KpiCard label="7-Day Total" value={fmtDuration(summary.weekSeconds)} accent="navy" icon={<Clock className="w-5 h-5" />} />
        <KpiCard label="Session Status" value={summary.active ? summary.active.status : 'OFFLINE'} accent={summary.active ? 'green' : 'amber'} icon={<FileCheck2 className="w-5 h-5" />} />
      </div>

      <div className="card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select className="input w-64" value={projectId} onChange={(e) => setProjectId(e.target.value)} disabled={Boolean(summary.active)}>
            <option value="">General / Unlinked</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.projectCode} — {p.title}</option>)}
          </select>
          {!summary.active && (
            <button onClick={() => act('start', { projectId: projectId || undefined })} className="btn-primary">
              <Play className="w-4 h-4" /> Start Work
            </button>
          )}
          {summary.active?.status === 'ACTIVE' && (
            <button onClick={() => act('pause')} className="btn-secondary">
              <Pause className="w-4 h-4" /> Pause
            </button>
          )}
          {summary.active?.status === 'PAUSED' && (
            <button onClick={() => act('resume')} className="btn-primary">
              <Play className="w-4 h-4" /> Resume
            </button>
          )}
          {summary.active && (
            <button onClick={() => act('end')} className="btn-secondary text-rose-700 border-rose-200 hover:bg-rose-50">
              <Square className="w-4 h-4" /> End Work
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-6 space-y-3">
          <h2 className="font-bold text-sr-navy">Submit Daily Work Report</h2>
          <form onSubmit={submitReport} className="space-y-3">
            <div><label className="label">Work Completed Today</label><textarea rows={2} className="input" required value={reportForm.completedWork} onChange={(e) => setReportForm({ ...reportForm, completedWork: e.target.value })} /></div>
            <div><label className="label">Problems / Blockers</label><input className="input" value={reportForm.blockers} onChange={(e) => setReportForm({ ...reportForm, blockers: e.target.value })} /></div>
            <div><label className="label">Tomorrow's Planned Work</label><input className="input" value={reportForm.plannedNext} onChange={(e) => setReportForm({ ...reportForm, plannedNext: e.target.value })} /></div>
            <button type="submit" className="btn-primary">Submit Daily Report</button>
          </form>
        </div>

        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-sr-line font-bold text-sr-navy">Recent Daily Reports ({reports.length})</div>
          <div className="divide-y divide-sr-line max-h-80 overflow-y-auto">
            {reports.length === 0 ? (
              <div className="p-6 text-xs text-sr-muted">No daily reports submitted yet.</div>
            ) : (
              reports.map((r) => (
                <div key={r.id} className="p-4 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-sr-navy">
                    <span>{r.user.fullName}</span>
                    <span className="font-mono text-sr-blue">{r.reportDate}</span>
                  </div>
                  <div className="text-sr-ink">{r.completedWork}</div>
                  {r.blockers && <div className="text-rose-700">Blocker: {r.blockers}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {isAdminOrHr && adminSessions.length > 0 && (
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-sr-line font-bold text-sr-navy">Company Work-Time Summary</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-sr-soft uppercase text-sr-muted">
                <tr>
                  <th className="text-left px-6 py-3">Employee</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-left px-4 py-3">Started</th>
                  <th className="text-left px-4 py-3">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sr-line">
                {adminSessions.map((s) => (
                  <tr key={s.id}>
                    <td className="px-6 py-3 font-semibold text-sr-navy">{s.user.fullName}</td>
                    <td className="px-4 py-3"><Badge status={s.status} /></td>
                    <td className="px-4 py-3 text-sr-muted">{fmtDateTime(s.startedAt)}</td>
                    <td className="px-4 py-3 font-mono">{fmtDuration(s.totalSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
