import { useEffect, useState } from 'react';
import { api, fmtDateTime } from '../lib/api';
import { Badge } from '../components/Ui';

export function EnquiriesPage() {
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const load = () => api('/enquiries').then(setEnquiries);
  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id: string, status: string) => {
    await api(`/enquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
          Module 09 &middot; CRM Lead Pipeline
        </div>
        <h1 className="text-2xl font-bold text-sr-navy mt-1">Business Enquiries ({enquiries.length})</h1>
        <p className="text-sm text-sr-muted mt-1">
          Public website submissions saved with verified IDs, email-logged to standalonerobotics@gmail.com, and synced into Excel.
        </p>
      </div>

      <div className="card overflow-hidden">
        {enquiries.length === 0 ? (
          <div className="p-8 text-sm text-sr-muted">No enquiries submitted yet. Test the public website form to see entries appear live here and in Excel.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-sr-soft text-xs uppercase text-sr-muted">
                <tr>
                  <th className="text-left px-6 py-3">Enquiry</th>
                  <th className="text-left px-4 py-3">Interest</th>
                  <th className="text-left px-4 py-3">Details</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-left px-4 py-3">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sr-line">
                {enquiries.map((e) => (
                  <tr key={e.id}>
                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-sr-navy">{e.name}</div>
                      <div className="text-xs text-sr-muted font-mono">{e.enquiryCode} · {e.company || 'Individual'}</div>
                      <div className="text-xs text-sr-muted">{e.email} · {e.phone}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium">{e.interest}</td>
                    <td className="px-4 py-3.5 text-xs text-sr-muted max-w-xs">{e.details}</td>
                    <td className="px-4 py-3.5">
                      <select
                        className="text-xs border border-sr-line rounded-lg px-2 py-1 font-semibold bg-white mb-1 block"
                        value={e.status}
                        onChange={(ev) => updateStatus(e.id, ev.target.value)}
                      >
                        {['NEW', 'ASSIGNED', 'CONTACTED', 'DISCUSSION', 'PROPOSAL_SENT', 'ACCEPTED', 'REJECTED', 'PROJECT_CREATED'].map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      <Badge status={e.status} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-sr-muted whitespace-nowrap">{fmtDateTime(e.createdAt)}</td>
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
