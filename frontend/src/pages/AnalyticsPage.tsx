import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { api, downloadUrl } from '../lib/api';
import { ProgressBar } from '../components/Ui';

export function AnalyticsPage() {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api('/analytics/detailed').then(setData);
  }, []);

  if (!data) return <div className="p-8 text-sm text-sr-muted">Loading analytics...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
            Module 15 &middot; Reports &amp; Analytics
          </div>
          <h1 className="text-2xl font-bold text-sr-navy mt-1">Company Analytics &amp; Exports</h1>
        </div>
        <div className="flex gap-2 print:hidden">
          <a href={downloadUrl('/analytics/export.csv')} className="btn-secondary">
            <Download className="w-4 h-4" /> Export CSV
          </a>
          <a href={downloadUrl('/exports/workbook')} className="btn-secondary">
            <Download className="w-4 h-4" /> Export Excel (.xlsx)
          </a>
          <button onClick={() => window.print()} className="btn-primary">
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5 space-y-3">
          <h2 className="font-bold text-sr-navy">Employees by Department</h2>
          <div className="space-y-2">
            {data.departments.map((d: any) => (
              <div key={d.code} className="flex items-center justify-between text-xs border-b border-sr-line pb-2">
                <span className="font-medium text-sr-ink">{d.name} ({d.code})</span>
                <span className="font-bold text-sr-navy">{d.employees}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5 space-y-3">
          <h2 className="font-bold text-sr-navy">Recruitment &amp; Enquiry Pipelines</h2>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-semibold text-sr-muted uppercase mb-2">Applications</div>
              {data.recruitmentFunnel.length === 0 ? (
                <div className="text-sr-muted">No applications yet</div>
              ) : (
                data.recruitmentFunnel.map((r: any) => (
                  <div key={r.status} className="flex justify-between py-1">
                    <span>{r.status}</span><b>{r.count}</b>
                  </div>
                ))
              )}
            </div>
            <div>
              <div className="font-semibold text-sr-muted uppercase mb-2">Enquiries</div>
              {data.enquiryFunnel.length === 0 ? (
                <div className="text-sr-muted">No enquiries yet</div>
              ) : (
                data.enquiryFunnel.map((e: any) => (
                  <div key={e.status} className="flex justify-between py-1">
                    <span>{e.status}</span><b>{e.count}</b>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-sr-line font-bold text-sr-navy">Project Progress &amp; Task Completion</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-sr-soft text-xs uppercase text-sr-muted">
              <tr>
                <th className="text-left px-6 py-3">Project</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Tasks</th>
                <th className="text-left px-4 py-3 w-48">Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sr-line">
              {data.projects.map((p: any) => (
                <tr key={p.projectCode}>
                  <td className="px-6 py-3">
                    <div className="font-semibold text-sr-navy">{p.title}</div>
                    <div className="text-xs font-mono text-sr-muted">{p.projectCode} · {p.members} members</div>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">{p.status}</td>
                  <td className="px-4 py-3 text-xs">{p.completedTasks} / {p.totalTasks}</td>
                  <td className="px-4 py-3"><ProgressBar percent={p.progressPercent} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
