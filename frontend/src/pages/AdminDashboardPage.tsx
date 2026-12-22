import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Inbox,
  RefreshCw,
  Users,
} from 'lucide-react';
import { api, downloadUrl, fmtDateTime } from '../lib/api';
import { Badge, KpiCard, ProgressBar } from '../components/Ui';

export function AdminDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [busyMsg, setBusyMsg] = useState('');

  const load = async () => {
    const res = await api('/analytics/overview');
    setData(res);
  };

  useEffect(() => {
    load();
  }, []);

  const syncExcel = async () => {
    setBusyMsg('Syncing multi-sheet Excel database...');
    try {
      const res = await api('/exports/sync-excel', { method: 'POST' });
      setBusyMsg(
        res.warning ||
          `Synced ${res.sheetCount} sheets to drive/${res.relativePath}`,
      );
      load();
    } catch (err: any) {
      setBusyMsg(err.message);
    }
  };

  const generateWord = async () => {
    setBusyMsg('Generating Word Executive Snapshot (.docx)...');
    try {
      const doc = await api('/exports/company-report', { method: 'POST' });
      setBusyMsg(`Saved Word report: drive/${doc.storagePath}`);
      load();
    } catch (err: any) {
      setBusyMsg(err.message);
    }
  };

  if (!data) {
    return <div className="p-8 text-sm text-sr-muted">Loading executive dashboard...</div>;
  }

  const s = data.stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
            Module 01 &middot; Central Control
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold text-sr-navy mt-1">
            CEO / Executive Overview
          </h1>
          <p className="text-sm text-sr-muted mt-1">
            Real-time company operations synced with Prisma DB, Drive folders, and multi-sheet Excel workbook.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={syncExcel} className="btn-secondary">
            <RefreshCw className="w-4 h-4" />
            Sync Excel DB
          </button>
          <a href={downloadUrl('/exports/workbook')} className="btn-secondary">
            <Download className="w-4 h-4" />
            Download .xlsx
          </a>
          <button onClick={generateWord} className="btn-primary">
            <FileText className="w-4 h-4" />
            Word Report (.docx)
          </button>
        </div>
      </div>

      {busyMsg && (
        <div className="bg-sr-tint border border-sr-blue/30 text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex items-center justify-between gap-2">
          <span>{busyMsg}</span>
          <button onClick={() => setBusyMsg('')} className="text-sr-blue hover:underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Active Employees"
          value={`${s.activeEmployees} / ${s.totalEmployees}`}
          sub="Organizational directory"
          accent="blue"
          icon={<Users className="w-5 h-5" />}
        />
        <KpiCard
          label="Active Projects"
          value={s.activeProjects}
          sub={`${s.totalProjects} total · ${s.completedProjects} completed`}
          accent="navy"
          icon={<FolderKanban className="w-5 h-5" />}
        />
        <KpiCard
          label="Pending Reviews"
          value={s.pendingReviewCount}
          sub={`${s.pendingTasks} open · ${s.completedTasks} completed`}
          accent="amber"
          icon={<AlertCircle className="w-5 h-5" />}
        />
        <KpiCard
          label="New Enquiries"
          value={s.newEnquiries}
          sub={`${s.documentsCount} Drive docs indexed`}
          accent={s.newEnquiries > 0 ? 'rose' : 'green'}
          icon={s.newEnquiries > 0 ? <Inbox className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
        />
      </div>

      {/* Projects Table */}
      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-sr-line flex items-center justify-between">
          <h2 className="font-bold text-sr-navy">Company Projects</h2>
          <Link to="/projects" className="text-xs font-semibold text-sr-blue hover:underline">
            View all / Create &rarr;
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-sr-soft text-xs uppercase text-sr-muted tracking-wider">
              <tr>
                <th className="text-left px-6 py-3">Project</th>
                <th className="text-left px-4 py-3">Leader</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3 w-48">Progress</th>
                <th className="text-right px-6 py-3">Tasks / Team</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sr-line">
              {data.projects.map((p: any) => (
                <tr key={p.id} className="hover:bg-sr-soft/60">
                  <td className="px-6 py-3.5">
                    <Link
                      to={`/projects/${p.id}`}
                      className="font-semibold text-sr-navy hover:text-sr-blue"
                    >
                      {p.title}
                    </Link>
                    <div className="text-xs text-sr-muted font-mono">{p.projectCode}</div>
                  </td>
                  <td className="px-4 py-3.5 text-sr-ink">{p.leader?.fullName || '—'}</td>
                  <td className="px-4 py-3.5"><Badge status={p.status} /></td>
                  <td className="px-4 py-3.5"><ProgressBar percent={p.progressPercent} /></td>
                  <td className="px-6 py-3.5 text-right text-xs text-sr-muted font-semibold">
                    {p._count.tasks} tasks · {p._count.members} members
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Activity & Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-sr-line flex items-center justify-between">
            <h2 className="font-bold text-sr-navy">Recent Activity</h2>
            <span className="inline-flex items-center gap-1 text-[11px] text-sr-muted">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Mirrored to Excel
            </span>
          </div>
          <div className="divide-y divide-sr-line max-h-80 overflow-y-auto">
            {data.recentActivities.map((a: any) => (
              <div key={a.id} className="px-6 py-3">
                <div className="text-xs font-medium text-sr-ink">{a.description}</div>
                <div className="text-[11px] text-sr-muted mt-0.5">
                  {a.project?.projectCode ? `${a.project.projectCode} · ` : ''}
                  {fmtDateTime(a.createdAt)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-sr-line">
            <h2 className="font-bold text-sr-navy">Security Audit Log</h2>
          </div>
          <div className="divide-y divide-sr-line max-h-80 overflow-y-auto">
            {data.auditLogs.map((l: any) => (
              <div key={l.id} className="px-6 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-sr-navy">{l.action}</div>
                  <div className="text-[11px] text-sr-muted truncate">
                    {l.actorEmail || 'system'} &rarr; {l.targetType} {l.targetId}
                  </div>
                </div>
                <div className="text-[10px] text-slate-400 shrink-0">
                  {fmtDateTime(l.createdAt)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
