import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, FileText, Plus, UserPlus } from 'lucide-react';
import { api, downloadUrl, fmtDate, humanize } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Badge, Modal, ProgressBar } from '../components/Ui';

export function ProjectDetailPage() {
  const { id } = useParams();
  const { user, isExecutive } = useAuth();
  const [project, setProject] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [view, setView] = useState<'list' | 'kanban'>('list');
  const [msg, setMsg] = useState('');
  const [taskModal, setTaskModal] = useState(false);
  const [memberModal, setMemberModal] = useState(false);

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    stageId: '',
    priority: 'MEDIUM',
    weight: 1,
    deadline: '',
    assigneeIds: [] as string[],
  });

  const [memberForm, setMemberForm] = useState({
    userId: '',
    projectRole: 'MEMBER',
    canDelegate: false,
    canReview: false,
  });

  const load = async () => {
    const [p, e] = await Promise.all([api(`/projects/${id}`), api('/employees')]);
    setProject(p);
    setEmployees(e);
  };

  useEffect(() => {
    load();
  }, [id]);

  if (!project) return <div className="p-8 text-sm text-sr-muted">Loading project...</div>;

  const myMember = project.members.find((m: any) => m.userId === user?.id);
  const canDelegate = isExecutive || myMember?.canDelegate || myMember?.projectRole === 'PROJECT_LEADER';
  const canManageTeam = isExecutive || myMember?.projectRole === 'PROJECT_LEADER' || myMember?.projectRole === 'PROJECT_MANAGER';

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/tasks', {
        method: 'POST',
        body: JSON.stringify({ ...taskForm, projectId: project.id, weight: Number(taskForm.weight) }),
      });
      setTaskModal(false);
      setTaskForm({ title: '', description: '', stageId: '', priority: 'MEDIUM', weight: 1, deadline: '', assigneeIds: [] });
      setMsg('Task assigned, email logged, and Excel DB synced.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const addMember = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api(`/projects/${project.id}/members`, {
        method: 'POST',
        body: JSON.stringify(memberForm),
      });
      setMemberModal(false);
      setMsg('Team member updated.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const updateStage = async (stageId: string, status: string) => {
    await api(`/projects/${project.id}/stages/${stageId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    load();
  };

  const genReport = async () => {
    setMsg('Generating Word Project Report (.docx)...');
    const doc = await api(`/exports/project-report/${project.id}`, { method: 'POST' });
    setMsg(`Generated Word Report: drive/${doc.storagePath}`);
    load();
  };

  const kanbanCols = [
    { key: 'ASSIGNED', label: 'Assigned' },
    { key: 'IN_PROGRESS', label: 'In Progress' },
    { key: 'SUBMITTED_FOR_REVIEW', label: 'In Review' },
    { key: 'REVISION_REQUIRED', label: 'Revision' },
    { key: 'COMPLETED', label: 'Completed' },
  ];

  return (
    <div className="space-y-6">
      <div className="card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-mono font-bold text-sr-blue">{project.projectCode} · {project.category}</div>
            <h1 className="text-2xl font-bold text-sr-navy mt-1">{project.title}</h1>
            <p className="text-sm text-sr-muted mt-1 max-w-3xl">{project.description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={genReport} className="btn-secondary">
              <FileText className="w-4 h-4" />
              Word Report (.docx)
            </button>
            {canManageTeam && (
              <button onClick={() => setMemberModal(true)} className="btn-secondary">
                <UserPlus className="w-4 h-4" />
                Manage Team
              </button>
            )}
            {canDelegate && (
              <button onClick={() => setTaskModal(true)} className="btn-primary">
                <Plus className="w-4 h-4" />
                Assign Task
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-sr-line text-xs">
          <div><span className="text-sr-muted">Leader:</span> <b className="text-sr-navy">{project.leader?.fullName || 'Unassigned'}</b></div>
          <div><span className="text-sr-muted">Target Date:</span> <b className="text-sr-navy">{fmtDate(project.targetDate)}</b></div>
          <div><ProgressBar percent={project.progressPercent} /></div>
        </div>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-2.5 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      {/* 8-Phase Engineering Lifecycle */}
      <div className="card p-6">
        <h2 className="font-bold text-sr-navy mb-4">Engineering Lifecycle (8 Phases)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {project.stages.map((s: any) => (
            <div key={s.id} className="rounded-xl border border-sr-line bg-sr-soft/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-sr-blue">
                <span>PHASE 0{s.stageOrder}</span>
                <span>{s._count.tasks} tasks</span>
              </div>
              <div className="text-sm font-bold text-sr-navy">{s.name}</div>
              {canManageTeam ? (
                <select
                  className="w-full text-[11px] rounded-lg border border-sr-line bg-white px-2 py-1 font-semibold"
                  value={s.status}
                  onChange={(e) => updateStage(s.id, e.target.value)}
                >
                  <option value="NOT_STARTED">Not Started</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="REVIEW">Review</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              ) : (
                <Badge status={s.status} />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Tasks List / Kanban */}
      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-sr-line flex items-center justify-between">
          <h2 className="font-bold text-sr-navy">Tasks ({project.tasks.length})</h2>
          <div className="flex gap-1 bg-sr-soft p-1 rounded-lg">
            <button onClick={() => setView('list')} className={`px-3 py-1 text-xs font-semibold rounded-md ${view === 'list' ? 'bg-white shadow-sm text-sr-navy' : 'text-sr-muted'}`}>List</button>
            <button onClick={() => setView('kanban')} className={`px-3 py-1 text-xs font-semibold rounded-md ${view === 'kanban' ? 'bg-white shadow-sm text-sr-navy' : 'text-sr-muted'}`}>Kanban</button>
          </div>
        </div>

        {view === 'list' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-sr-soft text-xs uppercase text-sr-muted">
                <tr>
                  <th className="text-left px-6 py-3">Task</th>
                  <th className="text-left px-4 py-3">Assignee(s)</th>
                  <th className="text-left px-4 py-3">Priority</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-left px-4 py-3">Due</th>
                  <th className="text-right px-6 py-3">Wt.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sr-line">
                {project.tasks.map((t: any) => (
                  <tr key={t.id} className="hover:bg-sr-soft/60">
                    <td className="px-6 py-3">
                      <Link to={`/tasks/${t.id}`} className="font-semibold text-sr-navy hover:text-sr-blue">
                        {t.title}
                      </Link>
                      <div className="text-xs text-sr-muted font-mono">
                        {t.taskCode}{t.stage ? ` · ${t.stage.name}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">{t.assignees.map((a: any) => a.user.fullName).join(', ')}</td>
                    <td className="px-4 py-3"><Badge status={t.priority} /></td>
                    <td className="px-4 py-3"><Badge status={t.status} /></td>
                    <td className="px-4 py-3 text-xs text-sr-muted">{fmtDate(t.deadline)}</td>
                    <td className="px-6 py-3 text-right text-xs font-bold">{t.weight}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4 grid grid-cols-1 md:grid-cols-5 gap-3 overflow-x-auto">
            {kanbanCols.map((col) => {
              const items = project.tasks.filter((t: any) => t.status === col.key || (col.key === 'COMPLETED' && t.status === 'APPROVED'));
              return (
                <div key={col.key} className="bg-sr-soft rounded-xl p-3 space-y-2 min-w-[200px]">
                  <div className="text-xs font-bold text-sr-navy uppercase tracking-wider flex justify-between">
                    <span>{col.label}</span>
                    <span className="text-sr-muted">{items.length}</span>
                  </div>
                  {items.map((t: any) => (
                    <Link key={t.id} to={`/tasks/${t.id}`} className="block bg-white border border-sr-line rounded-xl p-3 hover:border-sr-blue transition">
                      <div className="text-[10px] font-mono text-sr-blue font-bold">{t.taskCode}</div>
                      <div className="text-xs font-semibold text-sr-navy mt-1">{t.title}</div>
                      <div className="text-[10px] text-sr-muted mt-1">{t.assignees.map((a: any) => a.user.fullName).join(', ')}</div>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Team & Documents */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-sr-line"><h2 className="font-bold text-sr-navy">Project Team ({project.members.length})</h2></div>
          <div className="divide-y divide-sr-line">
            {project.members.map((m: any) => (
              <div key={m.id} className="px-6 py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-sr-navy">{m.user.fullName}</div>
                  <div className="text-xs text-sr-muted">{m.user.employeeProfile?.designation || m.user.email}</div>
                </div>
                <div className="text-right">
                  <Badge>{humanize(m.projectRole)}</Badge>
                  <div className="text-[10px] text-sr-muted mt-0.5">
                    {m.canDelegate ? 'Delegate ' : ''}{m.canReview ? '· Review' : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-sr-line"><h2 className="font-bold text-sr-navy">Drive Documents ({project.documents.length})</h2></div>
          <div className="divide-y divide-sr-line">
            {project.documents.length === 0 ? (
              <div className="p-6 text-xs text-sr-muted">No files yet. Click "Word Report (.docx)" or submit a task attachment.</div>
            ) : (
              project.documents.map((d: any) => (
                <div key={d.id} className="px-6 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-sr-navy truncate">{d.originalName}</div>
                    <div className="text-[10px] text-sr-muted font-mono truncate">drive/{d.storagePath}</div>
                  </div>
                  <a href={downloadUrl(`/documents/${d.id}/download`)} className="btn-secondary py-1 px-2.5 text-xs shrink-0">
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Create Task Modal */}
      <Modal open={taskModal} title="Assign / Delegate Task" onClose={() => setTaskModal(false)}>
        <form onSubmit={createTask} className="space-y-3.5">
          <div>
            <label className="label">Task Title</label>
            <input className="input" required value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Lifecycle Stage</label>
              <select className="input" value={taskForm.stageId} onChange={(e) => setTaskForm({ ...taskForm, stageId: e.target.value })}>
                <option value="">General</option>
                {project.stages.map((s: any) => (
                  <option key={s.id} value={s.id}>0{s.stageOrder}. {s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Priority</label>
              <select className="input" value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Deadline</label>
              <input type="date" className="input" value={taskForm.deadline} onChange={(e) => setTaskForm({ ...taskForm, deadline: e.target.value })} />
            </div>
            <div>
              <label className="label">Progress Weight</label>
              <input type="number" min="0.5" step="0.5" className="input" value={taskForm.weight} onChange={(e) => setTaskForm({ ...taskForm, weight: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="label">Requirements / Description</label>
            <textarea rows={3} className="input" value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} />
          </div>
          <div>
            <label className="label">Assign To (Project Members)</label>
            <div className="max-h-36 overflow-y-auto border border-sr-line rounded-xl p-2 space-y-1">
              {project.members.map((m: any) => (
                <label key={m.userId} className="flex items-center gap-2 text-xs px-2 py-1 hover:bg-sr-soft rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taskForm.assigneeIds.includes(m.userId)}
                    onChange={() =>
                      setTaskForm((f) => ({
                        ...f,
                        assigneeIds: f.assigneeIds.includes(m.userId)
                          ? f.assigneeIds.filter((x) => x !== m.userId)
                          : [...f.assigneeIds, m.userId],
                      }))
                    }
                  />
                  <span className="font-medium text-sr-navy">{m.user.fullName}</span>
                  <span className="text-sr-muted">({m.projectRole})</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setTaskModal(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Assign Task &amp; Notify</button>
          </div>
        </form>
      </Modal>

      {/* Manage Member Modal */}
      <Modal open={memberModal} title="Add / Update Project Member" onClose={() => setMemberModal(false)}>
        <form onSubmit={addMember} className="space-y-4">
          <div>
            <label className="label">Employee</label>
            <select className="input" required value={memberForm.userId} onChange={(e) => setMemberForm({ ...memberForm, userId: e.target.value })}>
              <option value="">Select employee...</option>
              {employees.map((e) => (
                <option key={e.userId} value={e.userId}>{e.fullName} ({e.employeeCode})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Project Role</label>
            <select className="input" value={memberForm.projectRole} onChange={(e) => setMemberForm({ ...memberForm, projectRole: e.target.value })}>
              <option value="MEMBER">Member</option>
              <option value="PROJECT_LEADER">Project Leader</option>
              <option value="PROJECT_MANAGER">Project Manager</option>
              <option value="REVIEWER">Reviewer</option>
            </select>
          </div>
          <div className="flex gap-6 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={memberForm.canDelegate} onChange={(e) => setMemberForm({ ...memberForm, canDelegate: e.target.checked })} />
              Can delegate subtasks
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={memberForm.canReview} onChange={(e) => setMemberForm({ ...memberForm, canReview: e.target.checked })} />
              Can review submissions
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setMemberModal(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Save Member Permissions</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
