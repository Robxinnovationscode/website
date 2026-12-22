import React, { useEffect, useState } from 'react';
import { CheckCircle2, Link2, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Modal } from '../components/Ui';

export function ClientsAdminPage() {
  const [clients, setClients] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [clientModal, setClientModal] = useState(false);
  const [assignModal, setAssignModal] = useState<string | null>(null);
  const [updateModal, setUpdateModal] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  const [cForm, setCForm] = useState({ contactName: '', companyName: '', email: '', phone: '', orgDetails: '' });
  const [aForm, setAForm] = useState({ projectId: '', scope: '', showTeam: true });
  const [uForm, setUForm] = useState({ title: '', milestoneName: '', summary: '' });

  const load = async () => {
    const [c, p] = await Promise.all([api('/clients'), api('/projects')]);
    setClients(c);
    setProjects(p);
  };

  useEffect(() => {
    load();
  }, []);

  const createClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api('/clients', { method: 'POST', body: JSON.stringify(cForm) });
    setClientModal(false);
    setMsg(`Created client ${res.clientCode} (${res.companyName}).`);
    load();
  };

  const assignProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModal) return;
    const res = await api(`/clients/${assignModal}/projects`, { method: 'POST', body: JSON.stringify(aForm) });
    setAssignModal(null);
    setMsg(`Linked project and generated client invite code: ${res.invite.code}`);
    load();
  };

  const createUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateModal) return;
    await api('/clients/updates', { method: 'POST', body: JSON.stringify({ ...uForm, clientProjectId: updateModal }) });
    setUpdateModal(null);
    setUForm({ title: '', milestoneName: '', summary: '' });
    setMsg('Published approved milestone update to Client Portal.');
    load();
  };

  const approveUpdate = async (id: string) => {
    await api(`/clients/updates/${id}/approve`, { method: 'PATCH', body: JSON.stringify({ status: 'APPROVED' }) });
    setMsg('Client update approved and emailed.');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
            Module 08 &middot; Client Administration
          </div>
          <h1 className="text-2xl font-bold text-sr-navy mt-1">Clients &amp; Portal Access ({clients.length})</h1>
        </div>
        <button onClick={() => setClientModal(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> New Client
        </button>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      <div className="space-y-4">
        {clients.map((c) => (
          <div key={c.id} className="card p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono font-bold text-sr-blue">{c.clientCode}</div>
                <h2 className="text-lg font-bold text-sr-navy">{c.companyName}</h2>
                <div className="text-xs text-sr-muted">{c.contactName} · {c.email} · {c.phone}</div>
              </div>
              <button onClick={() => setAssignModal(c.id)} className="btn-secondary text-xs">
                <Link2 className="w-3.5 h-3.5" /> Assign Project &amp; Invite
              </button>
            </div>

            {c.invites.length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs">
                {c.invites.map((inv: any) => (
                  <span key={inv.id} className="font-mono bg-sr-soft border border-sr-line px-2.5 py-1 rounded-lg">
                    Invite: <b>{inv.code}</b> ({inv.usedCount}/{inv.maxUses})
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-3">
              {c.projects.map((cp: any) => (
                <div key={cp.id} className="border border-sr-line rounded-xl p-4 bg-sr-soft/50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-sr-navy">Scope: {cp.scope || 'Standard delivery'}</div>
                    <button onClick={() => setUpdateModal(cp.id)} className="text-xs font-semibold text-sr-blue hover:underline">
                      + Post Milestone Update
                    </button>
                  </div>
                  {cp.updates.map((u: any) => (
                    <div key={u.id} className="bg-white border border-sr-line rounded-lg p-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-bold text-sr-navy">{u.title}</div>
                        <div className="text-sr-muted">{u.summary}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge status={u.status} />
                        {u.status === 'PENDING_APPROVAL' && (
                          <button onClick={() => approveUpdate(u.id)} className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Modal open={clientModal} title="Create Client Account" onClose={() => setClientModal(false)}>
        <form onSubmit={createClient} className="space-y-3">
          <div><label className="label">Company Name</label><input className="input" required value={cForm.companyName} onChange={(e) => setCForm({ ...cForm, companyName: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Contact Name</label><input className="input" required value={cForm.contactName} onChange={(e) => setCForm({ ...cForm, contactName: e.target.value })} /></div>
            <div><label className="label">Email</label><input type="email" className="input" required value={cForm.email} onChange={(e) => setCForm({ ...cForm, email: e.target.value })} /></div>
          </div>
          <div><label className="label">Phone</label><input className="input" value={cForm.phone} onChange={(e) => setCForm({ ...cForm, phone: e.target.value })} /></div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setClientModal(false)}>Cancel</button><button type="submit" className="btn-primary">Create Client</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(assignModal)} title="Assign Project to Client" onClose={() => setAssignModal(null)}>
        <form onSubmit={assignProject} className="space-y-3">
          <div>
            <label className="label">Project</label>
            <select className="input" required value={aForm.projectId} onChange={(e) => setAForm({ ...aForm, projectId: e.target.value })}>
              <option value="">Select project...</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.projectCode} — {p.title}</option>)}
            </select>
          </div>
          <div><label className="label">Approved Scope</label><textarea rows={2} className="input" value={aForm.scope} onChange={(e) => setAForm({ ...aForm, scope: e.target.value })} /></div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setAssignModal(null)}>Cancel</button><button type="submit" className="btn-primary">Link &amp; Send Invite</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(updateModal)} title="Post Client Milestone Update" onClose={() => setUpdateModal(null)}>
        <form onSubmit={createUpdate} className="space-y-3">
          <div><label className="label">Update Title</label><input className="input" required value={uForm.title} onChange={(e) => setUForm({ ...uForm, title: e.target.value })} /></div>
          <div><label className="label">Milestone Phase</label><input className="input" value={uForm.milestoneName} onChange={(e) => setUForm({ ...uForm, milestoneName: e.target.value })} /></div>
          <div><label className="label">Client-Visible Summary</label><textarea rows={3} className="input" required value={uForm.summary} onChange={(e) => setUForm({ ...uForm, summary: e.target.value })} /></div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setUpdateModal(null)}>Cancel</button><button type="submit" className="btn-primary">Publish Update</button></div>
        </form>
      </Modal>
    </div>
  );
}
