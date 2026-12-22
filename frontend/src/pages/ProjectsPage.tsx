import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api, fmtDate } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Badge, Modal, ProgressBar } from '../components/Ui';

export function ProjectsPage() {
  const { isExecutive } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'Autonomous Mobile Robots (AMR)',
    description: '',
    priority: 'HIGH',
    visibility: 'INTERNAL',
    clientName: '',
    targetDate: '',
    leaderId: '',
    memberIds: [] as string[],
  });
  const [err, setErr] = useState('');

  const load = async () => {
    const [p, e] = await Promise.all([api('/projects'), api('/employees')]);
    setProjects(p);
    setEmployees(e);
  };

  useEffect(() => {
    load();
  }, []);

  const toggleMember = (userId: string) => {
    setForm((f) => ({
      ...f,
      memberIds: f.memberIds.includes(userId)
        ? f.memberIds.filter((id) => id !== userId)
        : [...f.memberIds, userId],
    }));
  };

  const createProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await api('/projects', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setOpen(false);
      setForm({
        title: '',
        category: 'Autonomous Mobile Robots (AMR)',
        description: '',
        priority: 'HIGH',
        visibility: 'INTERNAL',
        clientName: '',
        targetDate: '',
        leaderId: '',
        memberIds: [],
      });
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
            Module 03 &middot; Shared Projects
          </div>
          <h1 className="text-2xl font-bold text-sr-navy mt-1">Projects</h1>
        </div>
        {isExecutive && (
          <button onClick={() => setOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4" />
            New Project
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {projects.map((p) => (
          <Link
            key={p.id}
            to={`/projects/${p.id}`}
            className="card p-6 hover:border-sr-blue hover:shadow-md transition flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs font-mono font-bold text-sr-blue">
                  {p.projectCode}
                </span>
                <div className="flex gap-1.5">
                  <Badge status={p.priority} />
                  <Badge status={p.status} />
                </div>
              </div>
              <h2 className="text-lg font-bold text-sr-navy mt-2">{p.title}</h2>
              <p className="text-xs text-sr-muted mt-1 line-clamp-2">
                {p.description || 'No description yet.'}
              </p>
            </div>
            <div className="space-y-2.5">
              <ProgressBar percent={p.progressPercent} />
              <div className="flex items-center justify-between text-xs text-sr-muted">
                <span>Lead: {p.leader?.fullName || 'Unassigned'}</span>
                <span>{p._count.tasks} tasks · {p._count.members} members · Due {fmtDate(p.targetDate)}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>

      <Modal open={open} title="Create New Project" onClose={() => setOpen(false)}>
        <form onSubmit={createProject} className="space-y-4">
          <div>
            <label className="label">Project Title</label>
            <input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Category</label>
              <input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </div>
            <div>
              <label className="label">Priority</label>
              <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Project Leader</label>
              <select className="input" value={form.leaderId} onChange={(e) => setForm({ ...form, leaderId: e.target.value })}>
                <option value="">Select leader...</option>
                {employees.map((e) => (
                  <option key={e.userId} value={e.userId}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Target Date</label>
              <input type="date" className="input" value={form.targetDate} onChange={(e) => setForm({ ...form, targetDate: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Client Name (optional)</label>
            <input className="input" placeholder="Internal R&D or client name" value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea rows={3} className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <label className="label">Enroll Team Members</label>
            <div className="max-h-40 overflow-y-auto border border-sr-line rounded-xl p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {employees.map((e) => (
                <label key={e.userId} className="flex items-center gap-2 text-xs px-2 py-1.5 rounded hover:bg-sr-soft cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.memberIds.includes(e.userId)}
                    onChange={() => toggleMember(e.userId)}
                  />
                  <span className="truncate font-medium text-sr-navy">{e.fullName}</span>
                </label>
              ))}
            </div>
          </div>
          {err && <div className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg">{err}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Create Project &amp; 8 Stages</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
