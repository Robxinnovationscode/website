import React, { useEffect, useState } from 'react';
import { Award, KeyRound, Plus, Users } from 'lucide-react';
import { api, fmtDate } from '../lib/api';
import { Badge, Modal } from '../components/Ui';

export function InternshipsAdminPage() {
  const [batches, setBatches] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [batchModal, setBatchModal] = useState(false);
  const [teamModal, setTeamModal] = useState(false);
  const [msg, setMsg] = useState('');

  const [batchForm, setBatchForm] = useState({
    title: '',
    description: '',
    positions: 'Robotics, Embedded, AI/ML',
    capacity: 20,
    startDate: '',
    endDate: '',
  });
  const [teamForm, setTeamForm] = useState({
    batchId: '',
    name: '',
    description: '',
    projectTitle: '',
    mentorIds: [] as string[],
  });

  const load = async () => {
    const [b, e] = await Promise.all([api('/internships/batches'), api('/employees')]);
    setBatches(b);
    setEmployees(e);
  };

  useEffect(() => {
    load();
  }, []);

  const createBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/internships/batches', {
      method: 'POST',
      body: JSON.stringify({ ...batchForm, capacity: Number(batchForm.capacity) }),
    });
    setBatchModal(false);
    setMsg('Internship batch created and synced to Excel.');
    load();
  };

  const createTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api('/internships/teams', {
      method: 'POST',
      body: JSON.stringify(teamForm),
    });
    setTeamModal(false);
    setMsg(`Team ${res.team.teamCode} created with joining code ${res.invite.code}.`);
    load();
  };

  const issueCode = async (teamId: string) => {
    const inv = await api(`/internships/teams/${teamId}/invites`, {
      method: 'POST',
      body: JSON.stringify({ maxUses: 10, expiresInDays: 30 }),
    });
    setMsg(`Generated new joining code: ${inv.code}`);
    load();
  };

  const issueCertificate = async (memberId: string) => {
    await api(`/internships/members/${memberId}/completion`, {
      method: 'PATCH',
      body: JSON.stringify({ completionStatus: 'COMPLETED', certificateStatus: 'ISSUED' }),
    });
    setMsg('Completion certificate generated in drive/Internships/Certificates/ and intern notified.');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
            Module 05 &middot; Internship Administration
          </div>
          <h1 className="text-2xl font-bold text-sr-navy mt-1">Internship Batches &amp; Teams</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setTeamModal(true)} className="btn-secondary">
            <Users className="w-4 h-4" /> New Team
          </button>
          <button onClick={() => setBatchModal(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> New Batch
          </button>
        </div>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      <div className="space-y-5">
        {batches.map((b) => (
          <div key={b.id} className="card p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono font-bold text-sr-blue">{b.batchCode}</div>
                <h2 className="text-lg font-bold text-sr-navy">{b.title}</h2>
                <p className="text-xs text-sr-muted mt-0.5">
                  {fmtDate(b.startDate)} &rarr; {fmtDate(b.endDate)} · Capacity: {b.capacity} · {b.positions}
                </p>
              </div>
              <Badge status={b.status} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {b.teams.map((t: any) => (
                <div key={t.id} className="border border-sr-line rounded-xl p-4 bg-sr-soft/60 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-mono font-bold text-sr-blue">{t.teamCode}</div>
                      <div className="font-bold text-sr-navy">{t.name}</div>
                      <div className="text-xs text-sr-muted">
                        Mentors: {t.mentors.map((m: any) => m.mentor.fullName).join(', ') || 'Unassigned'}
                      </div>
                    </div>
                    <button onClick={() => issueCode(t.id)} className="btn-secondary py-1 px-2.5 text-xs">
                      <KeyRound className="w-3.5 h-3.5" /> New Code
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {t.invites.map((inv: any) => (
                      <span key={inv.id} className="text-[11px] font-mono bg-white border border-sr-line px-2 py-0.5 rounded-md">
                        {inv.code} ({inv.usedCount}/{inv.maxUses})
                      </span>
                    ))}
                  </div>

                  <div className="divide-y divide-sr-line bg-white rounded-lg border border-sr-line">
                    {t.members.length === 0 ? (
                      <div className="p-3 text-xs text-sr-muted">No interns joined yet.</div>
                    ) : (
                      t.members.map((m: any) => (
                        <div key={m.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <div className="font-semibold text-sr-navy">{m.user.fullName}</div>
                            <div className="text-[11px] text-sr-muted">{m.completionStatus} · Cert: {m.certificateStatus}</div>
                          </div>
                          {m.certificateStatus !== 'ISSUED' && (
                            <button onClick={() => issueCertificate(m.id)} className="text-sr-blue font-semibold inline-flex items-center gap-1 hover:underline">
                              <Award className="w-3.5 h-3.5" /> Approve Cert
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Modal open={batchModal} title="Create Internship Batch" onClose={() => setBatchModal(false)}>
        <form onSubmit={createBatch} className="space-y-3">
          <div><label className="label">Batch Title</label><input className="input" required value={batchForm.title} onChange={(e) => setBatchForm({ ...batchForm, title: e.target.value })} placeholder="e.g. AI & Robotics – Summer 2027" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Start Date</label><input type="date" className="input" required value={batchForm.startDate} onChange={(e) => setBatchForm({ ...batchForm, startDate: e.target.value })} /></div>
            <div><label className="label">End Date</label><input type="date" className="input" required value={batchForm.endDate} onChange={(e) => setBatchForm({ ...batchForm, endDate: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Positions</label><input className="input" value={batchForm.positions} onChange={(e) => setBatchForm({ ...batchForm, positions: e.target.value })} /></div>
            <div><label className="label">Capacity</label><input type="number" className="input" value={batchForm.capacity} onChange={(e) => setBatchForm({ ...batchForm, capacity: Number(e.target.value) })} /></div>
          </div>
          <div><label className="label">Description</label><textarea rows={2} className="input" value={batchForm.description} onChange={(e) => setBatchForm({ ...batchForm, description: e.target.value })} /></div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setBatchModal(false)}>Cancel</button><button type="submit" className="btn-primary">Create Batch</button></div>
        </form>
      </Modal>

      <Modal open={teamModal} title="Create Internship Team" onClose={() => setTeamModal(false)}>
        <form onSubmit={createTeam} className="space-y-3">
          <div>
            <label className="label">Batch</label>
            <select className="input" required value={teamForm.batchId} onChange={(e) => setTeamForm({ ...teamForm, batchId: e.target.value })}>
              <option value="">Select batch...</option>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.batchCode} — {b.title}</option>)}
            </select>
          </div>
          <div><label className="label">Team Name</label><input className="input" required value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} /></div>
          <div><label className="label">Internship Project Title</label><input className="input" value={teamForm.projectTitle} onChange={(e) => setTeamForm({ ...teamForm, projectTitle: e.target.value })} placeholder="Optional" /></div>
          <div>
            <label className="label">Assign Mentor(s)</label>
            <div className="max-h-36 overflow-y-auto border border-sr-line rounded-xl p-2 space-y-1">
              {employees.map((e) => (
                <label key={e.userId} className="flex items-center gap-2 text-xs px-2 py-1 hover:bg-sr-soft rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={teamForm.mentorIds.includes(e.userId)}
                    onChange={() =>
                      setTeamForm((f) => ({
                        ...f,
                        mentorIds: f.mentorIds.includes(e.userId)
                          ? f.mentorIds.filter((x) => x !== e.userId)
                          : [...f.mentorIds, e.userId],
                      }))
                    }
                  />
                  <span>{e.fullName}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setTeamModal(false)}>Cancel</button><button type="submit" className="btn-primary">Create Team &amp; Code</button></div>
        </form>
      </Modal>
    </div>
  );
}
