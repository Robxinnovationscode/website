import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api, fmtDateTime } from '../lib/api';

export function CmsAdminPage() {
  const [sections, setSections] = useState<any[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { title: string; payloadJson: string }>>({});
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await api<any[]>('/cms');
    setSections(res);
    const map: Record<string, { title: string; payloadJson: string }> = {};
    res.forEach((s) => {
      let pretty = s.payloadJson;
      try {
        pretty = JSON.stringify(JSON.parse(s.payloadJson), null, 2);
      } catch {}
      map[s.sectionKey] = { title: s.title, payloadJson: pretty };
    });
    setDrafts(map);
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (sectionKey: string) => {
    try {
      await api(`/cms/${sectionKey}`, {
        method: 'PUT',
        body: JSON.stringify(drafts[sectionKey]),
      });
      setMsg(`Saved "${sectionKey}" to Website CMS and synced Excel DB.`);
      load();
    } catch (err: any) {
      setMsg(`Error: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
          Module 12 &middot; Website Content Management
        </div>
        <h1 className="text-2xl font-bold text-sr-navy mt-1">Public Website CMS</h1>
        <p className="text-sm text-sr-muted mt-1">
          Changes saved here update the public website dynamically without editing HTML source code.
        </p>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {sections.map((s) => (
          <div key={s.sectionKey} className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase text-sr-blue">{s.sectionKey}</span>
              <span className="text-[11px] text-sr-muted">Updated {fmtDateTime(s.updatedAt)}</span>
            </div>
            <input
              className="input font-semibold"
              value={drafts[s.sectionKey]?.title || ''}
              onChange={(e) =>
                setDrafts((d) => ({
                  ...d,
                  [s.sectionKey]: { ...d[s.sectionKey], title: e.target.value },
                }))
              }
            />
            <textarea
              rows={6}
              className="input font-mono text-xs"
              value={drafts[s.sectionKey]?.payloadJson || ''}
              onChange={(e) =>
                setDrafts((d) => ({
                  ...d,
                  [s.sectionKey]: { ...d[s.sectionKey], payloadJson: e.target.value },
                }))
              }
            />
            <button onClick={() => save(s.sectionKey)} className="btn-primary text-xs">
              <Save className="w-3.5 h-3.5" /> Save Section
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
