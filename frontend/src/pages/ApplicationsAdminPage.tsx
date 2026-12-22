import { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { api, downloadUrl, fmtDateTime } from '../lib/api';
import { Badge } from '../components/Ui';

export function ApplicationsAdminPage() {
  const [apps, setApps] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const load = () => api('/applications').then(setApps);
  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id: string, status: string) => {
    await api(`/applications/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setMsg(`Updated application status to ${status} and logged applicant email.`);
    load();
  };

  const onboard = async (id: string) => {
    const res = await api(`/applications/${id}/onboard-intern`, { method: 'POST' });
    setMsg(`Intern account activated for ${res.email} (temp password: ${res.tempPassword || 'existing'}).`);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
          Module 06 &middot; Recruitment Pipeline
        </div>
        <h1 className="text-2xl font-bold text-sr-navy mt-1">Applications ({apps.length})</h1>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      <div className="card overflow-hidden">
        {apps.length === 0 ? (
          <div className="p-8 text-sm text-sr-muted">No applications received yet. Submissions from the public Careers form appear here automatically.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-sr-soft text-xs uppercase text-sr-muted">
                <tr>
                  <th className="text-left px-6 py-3">Applicant</th>
                  <th className="text-left px-4 py-3">Position / College</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-left px-4 py-3">Resume</th>
                  <th className="text-right px-6 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sr-line">
                {apps.map((a) => (
                  <tr key={a.id}>
                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-sr-navy">{a.fullName}</div>
                      <div className="text-xs font-mono text-sr-muted">{a.applicationCode} · {a.email}</div>
                      <div className="text-[11px] text-sr-muted">{a.phone} · {fmtDateTime(a.createdAt)}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="font-medium text-sr-ink">{a.position}</div>
                      <div className="text-sr-muted">{a.college} {a.department}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        className="text-xs border border-sr-line rounded-lg px-2 py-1 font-semibold bg-white mb-1 block"
                        value={a.status}
                        onChange={(e) => updateStatus(a.id, e.target.value)}
                      >
                        {['SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'SELECTED', 'REJECTED', 'ON_HOLD', 'JOINED'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      <Badge status={a.status} />
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {a.resumeDocId ? (
                        <a href={downloadUrl(`/documents/${a.resumeDocId}/download`)} className="text-sr-blue underline font-semibold">
                          Download Resume
                        </a>
                      ) : (
                        <span className="text-sr-muted">None</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {a.status !== 'JOINED' && (
                        <button onClick={() => onboard(a.id)} className="btn-secondary py-1 px-2.5 text-xs">
                          <UserCheck className="w-3.5 h-3.5" /> Onboard Intern
                        </button>
                      )}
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
