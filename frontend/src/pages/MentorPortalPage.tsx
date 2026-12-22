import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FolderKanban, KeyRound, Users } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, KpiCard, ProgressBar } from '../components/Ui';

export function MentorPortalPage() {
  const [data, setData] = useState<any>(null);
  const [msg, setMsg] = useState('');

  const load = () => api('/internships/mentor-dashboard').then(setData);
  useEffect(() => {
    load();
  }, []);

  if (!data) return <div className="p-8 text-sm text-sr-muted">Loading mentor portal...</div>;

  const totalInterns = data.teams.reduce((s: number, t: any) => s + t.members.length, 0);

  const recommend = async (memberId: string) => {
    await api(`/internships/members/${memberId}/completion`, {
      method: 'PATCH',
      body: JSON.stringify({ completionStatus: 'RECOMMENDED', mentorAssessment: 'Recommended for completion certificate.' }),
    });
    setMsg('Recommended intern for completion approval.');
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
          Module 07 &middot; Mentor Portal
        </div>
        <h1 className="text-2xl font-bold text-sr-navy mt-1">Intern Supervision</h1>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="Assigned Teams" value={data.teams.length} accent="blue" icon={<Users className="w-5 h-5" />} />
        <KpiCard label="Active Interns" value={totalInterns} accent="navy" icon={<KeyRound className="w-5 h-5" />} />
        <KpiCard label="Awaiting Review" value={data.pendingReviews.length} accent="amber" icon={<FolderKanban className="w-5 h-5" />} />
      </div>

      {data.pendingReviews.length > 0 && (
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-sr-line font-bold text-sr-navy">Submissions Awaiting Review</div>
          <div className="divide-y divide-sr-line">
            {data.pendingReviews.map((t: any) => (
              <Link key={t.id} to={`/tasks/${t.id}`} className="block px-6 py-3.5 hover:bg-sr-soft/60">
                <div className="flex justify-between">
                  <span className="font-semibold text-sm text-sr-navy">{t.title}</span>
                  <Badge status={t.status} />
                </div>
                <div className="text-xs text-sr-muted mt-0.5">{t.project.projectCode} · {t.assignees.map((a: any) => a.user.fullName).join(', ')}</div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {data.teams.map((t: any) => (
          <div key={t.id} className="card p-5 space-y-3">
            <div className="flex justify-between items-start">
              <div>
                <div className="text-xs font-mono font-bold text-sr-blue">{t.teamCode} · {t.batch.title}</div>
                <h2 className="text-lg font-bold text-sr-navy">{t.name}</h2>
              </div>
              {t.projectId && (
                <Link to={`/projects/${t.projectId}`} className="btn-secondary py-1 px-2.5 text-xs">Open Project</Link>
              )}
            </div>
            <div className="text-xs text-sr-muted">
              Active Joining Codes: {t.invites.map((i: any) => `${i.code} (${i.usedCount}/${i.maxUses})`).join(', ') || 'None'}
            </div>
            <div className="divide-y divide-sr-line border border-sr-line rounded-xl">
              {t.members.map((m: any) => (
                <div key={m.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-sr-navy">{m.user.fullName}</div>
                    <div className="text-sr-muted">{m.user.email} · {m.completionStatus}</div>
                  </div>
                  {m.completionStatus === 'IN_TRAINING' && (
                    <button onClick={() => recommend(m.id)} className="text-emerald-700 font-semibold inline-flex items-center gap-1 hover:underline">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Recommend Completion
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {data.projects.length > 0 && (
        <div className="card p-5 space-y-3">
          <h2 className="font-bold text-sr-navy">Internship Projects</h2>
          {data.projects.map((p: any) => (
            <Link key={p.id} to={`/projects/${p.id}`} className="block border border-sr-line rounded-xl p-4 hover:border-sr-blue">
              <div className="flex justify-between mb-2">
                <span className="font-semibold text-sr-navy">{p.title}</span>
                <span className="text-xs font-mono text-sr-blue">{p.projectCode}</span>
              </div>
              <ProgressBar percent={p.progressPercent} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
