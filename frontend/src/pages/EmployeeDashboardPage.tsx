import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, FolderKanban, ListTodo } from 'lucide-react';
import { api, fmtDate } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Badge, KpiCard, ProgressBar } from '../components/Ui';

export function EmployeeDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api('/analytics/overview').then(setData);
  }, []);

  if (!data) {
    return <div className="p-8 text-sm text-sr-muted">Loading workspace...</div>;
  }

  const s = data.stats;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
          Module 02 &middot; Employee CRM Workspace
        </div>
        <h1 className="text-2xl lg:text-3xl font-bold text-sr-navy mt-1">
          Welcome, {user?.fullName}
        </h1>
        <p className="text-sm text-sr-muted mt-1">
          {user?.employeeCode ? `${user.employeeCode} · ` : ''}
          {user?.designation || 'Team Member'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="My Projects"
          value={s.myProjects}
          accent="blue"
          icon={<FolderKanban className="w-5 h-5" />}
        />
        <KpiCard
          label="Pending Tasks"
          value={s.pendingTasks}
          sub={`${s.assignedTasks} assigned total`}
          accent="navy"
          icon={<ListTodo className="w-5 h-5" />}
        />
        <KpiCard
          label="Awaiting Review"
          value={s.awaitingReview}
          sub={`${s.delegatedByMe} delegated by you`}
          accent="amber"
          icon={<AlertCircle className="w-5 h-5" />}
        />
        <KpiCard
          label="Completed"
          value={s.completedTasks}
          accent="green"
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-sr-line flex items-center justify-between">
            <h2 className="font-bold text-sr-navy">Assigned Projects</h2>
            <Link to="/projects" className="text-xs font-semibold text-sr-blue hover:underline">
              Open all &rarr;
            </Link>
          </div>
          <div className="divide-y divide-sr-line">
            {data.projects.length === 0 ? (
              <div className="p-6 text-sm text-sr-muted">No projects assigned yet.</div>
            ) : (
              data.projects.map((p: any) => {
                const membership = p.members?.[0];
                return (
                  <Link
                    key={p.id}
                    to={`/projects/${p.id}`}
                    className="block px-6 py-4 hover:bg-sr-soft/60 transition"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-sr-navy">{p.title}</div>
                        <div className="text-xs text-sr-muted font-mono mt-0.5">
                          {p.projectCode} · Role: {membership?.projectRole || 'MEMBER'}
                          {membership?.canDelegate ? ' · Can Delegate' : ''}
                        </div>
                      </div>
                      <Badge status={p.status} />
                    </div>
                    <div className="mt-3"><ProgressBar percent={p.progressPercent} /></div>
                  </Link>
                );
              })
            )}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-sr-line flex items-center justify-between">
            <h2 className="font-bold text-sr-navy">My Tasks</h2>
            <Link to="/tasks" className="text-xs font-semibold text-sr-blue hover:underline">
              View all &rarr;
            </Link>
          </div>
          <div className="divide-y divide-sr-line">
            {data.tasks.length === 0 ? (
              <div className="p-6 text-sm text-sr-muted">No tasks assigned to you yet.</div>
            ) : (
              data.tasks.map((t: any) => (
                <Link
                  key={t.id}
                  to={`/tasks/${t.id}`}
                  className="block px-6 py-3.5 hover:bg-sr-soft/60 transition"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-sr-navy">{t.title}</div>
                      <div className="text-xs text-sr-muted mt-0.5">
                        <span className="font-mono">{t.taskCode}</span> · {t.project?.projectCode} · Due {fmtDate(t.deadline)}
                      </div>
                    </div>
                    <Badge status={t.status} />
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
