import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, KeyRound } from 'lucide-react';
import { api, fmtDate } from '../lib/api';
import { Badge, ProgressBar } from '../components/Ui';

export function InternPortalPage() {
  const [data, setData] = useState<any>(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => api('/internships/intern-dashboard').then(setData);
  useEffect(() => {
    load();
  }, []);

  const joinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api('/internships/join-team', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      setCode('');
      setMsg(res.message);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  if (!data) return <div className="p-8 text-sm text-sr-muted">Loading intern portal...</div>;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
          Module 05 &middot; Intern Portal
        </div>
        <h1 className="text-2xl font-bold text-sr-navy mt-1">Training &amp; Project Workspace</h1>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      {/* Join Team via Code */}
      <div className="card p-5">
        <h2 className="font-bold text-sr-navy mb-2 flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-sr-blue" />
          Join Internship Team with Code
        </h2>
        <form onSubmit={joinTeam} className="flex flex-wrap gap-3">
          <input
            className="input max-w-xs font-mono uppercase"
            placeholder="e.g. SR-AIRO-2026"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <button type="submit" className="btn-primary">Join Team</button>
        </form>
      </div>

      {/* Team Memberships & Certificate Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.memberships.map((m: any) => (
          <div key={m.id} className="card p-5 space-y-2">
            <div className="text-xs font-mono font-bold text-sr-blue">{m.team.batch.title}</div>
            <h3 className="text-lg font-bold text-sr-navy">{m.team.name}</h3>
            <div className="text-xs text-sr-muted">
              Mentor(s): {m.team.mentors.map((mt: any) => mt.mentor.fullName).join(', ')}
            </div>
            <div className="flex items-center gap-2 pt-2">
              <Badge status={m.completionStatus} />
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-sr-navy">
                <Award className="w-3.5 h-3.5 text-sr-amber" /> Certificate: {m.certificateStatus}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Projects & Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5 space-y-3">
          <h2 className="font-bold text-sr-navy">Assigned Internship Projects</h2>
          {data.projects.length === 0 ? (
            <div className="text-xs text-sr-muted">Join a team using your mentor's code to unlock your project.</div>
          ) : (
            data.projects.map((p: any) => (
              <Link key={p.id} to={`/projects/${p.id}`} className="block border border-sr-line rounded-xl p-4 hover:border-sr-blue">
                <div className="font-semibold text-sr-navy">{p.title}</div>
                <div className="text-xs font-mono text-sr-muted mb-2">{p.projectCode}</div>
                <ProgressBar percent={p.progressPercent} />
              </Link>
            ))
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-sr-line font-bold text-sr-navy">My Assigned Tasks</div>
          <div className="divide-y divide-sr-line">
            {data.tasks.length === 0 ? (
              <div className="p-5 text-xs text-sr-muted">No tasks assigned yet.</div>
            ) : (
              data.tasks.map((t: any) => (
                <Link key={t.id} to={`/tasks/${t.id}`} className="block px-5 py-3 hover:bg-sr-soft/60">
                  <div className="flex justify-between">
                    <span className="text-sm font-semibold text-sr-navy">{t.title}</span>
                    <Badge status={t.status} />
                  </div>
                  <div className="text-xs text-sr-muted mt-0.5">{t.taskCode} · Due {fmtDate(t.deadline)}</div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
