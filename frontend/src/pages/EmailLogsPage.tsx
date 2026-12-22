import { useEffect, useState } from 'react';
import { api, fmtDateTime } from '../lib/api';
import { Badge } from '../components/Ui';

export function EmailLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  useEffect(() => {
    api('/notifications/email-logs').then(setLogs);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
          Module 11 &middot; Notification Engine
        </div>
        <h1 className="text-2xl font-bold text-sr-navy mt-1">Email Automation Logs</h1>
        <p className="text-sm text-sr-muted mt-1">
          Company hub: <b className="text-sr-navy">standalonerobotics@gmail.com</b>. Configure SMTP in backend/.env to enable live delivery.
        </p>
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-sr-soft text-xs uppercase text-sr-muted">
              <tr>
                <th className="text-left px-6 py-3">Event</th>
                <th className="text-left px-4 py-3">Recipient</th>
                <th className="text-left px-4 py-3">Subject</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sr-line">
              {logs.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-xs text-sr-muted text-center">No email events logged yet.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-6 py-3 text-xs font-mono font-bold text-sr-blue">{l.eventType}</td>
                    <td className="px-4 py-3 text-xs">{l.recipient}{l.cc ? <div className="text-sr-muted">CC: {l.cc}</div> : null}</td>
                    <td className="px-4 py-3 text-xs font-medium text-sr-navy">{l.subject}</td>
                    <td className="px-4 py-3"><Badge status={l.status} /></td>
                    <td className="px-4 py-3 text-xs text-sr-muted whitespace-nowrap">{fmtDateTime(l.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
