import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate } from '../lib/api';
import { Badge } from '../components/Ui';

export function TasksPage() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [filter, setFilter] = useState('ALL');

  useEffect(() => {
    api('/tasks').then(setTasks);
  }, []);

  const filtered = filter === 'ALL' ? tasks : tasks.filter((t) => t.status === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
            Shared Task Engine
          </div>
          <h1 className="text-2xl font-bold text-sr-navy mt-1">Tasks</h1>
        </div>
        <select
          className="input w-48"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="ALL">All Statuses</option>
          <option value="ASSIGNED">Assigned</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="SUBMITTED_FOR_REVIEW">Submitted for Review</option>
          <option value="REVISION_REQUIRED">Revision Required</option>
          <option value="COMPLETED">Completed</option>
        </select>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-sr-soft text-xs uppercase text-sr-muted">
              <tr>
                <th className="text-left px-6 py-3">Task</th>
                <th className="text-left px-4 py-3">Project</th>
                <th className="text-left px-4 py-3">Assignee(s)</th>
                <th className="text-left px-4 py-3">Priority</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Deadline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sr-line">
              {filtered.map((t) => (
                <tr key={t.id} className="hover:bg-sr-soft/60">
                  <td className="px-6 py-3.5">
                    <Link to={`/tasks/${t.id}`} className="font-semibold text-sr-navy hover:text-sr-blue">
                      {t.title}
                    </Link>
                    <div className="text-xs text-sr-muted font-mono">
                      {t.taskCode} · {t._count.submissions} sub. · {t._count.comments} comments
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <Link to={`/projects/${t.project.id}`} className="text-sr-blue font-mono hover:underline">
                      {t.project.projectCode}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-xs">{t.assignees.map((a: any) => a.user.fullName).join(', ')}</td>
                  <td className="px-4 py-3.5"><Badge status={t.priority} /></td>
                  <td className="px-4 py-3.5"><Badge status={t.status} /></td>
                  <td className="px-4 py-3.5 text-xs text-sr-muted">{fmtDate(t.deadline)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
