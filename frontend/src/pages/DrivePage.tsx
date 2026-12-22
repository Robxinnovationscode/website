import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Folder, RefreshCw, Upload } from 'lucide-react';
import { api, downloadUrl, fmtDateTime } from '../lib/api';

function TreeNode({ node, depth = 0 }: { node: any; depth?: number }) {
  return (
    <div>
      <div
        className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-sr-soft text-xs"
        style={{ paddingLeft: `${depth * 18 + 12}px` }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {node.type === 'folder' ? (
            <Folder className="w-4 h-4 text-sr-amber shrink-0" />
          ) : node.name.endsWith('.xlsx') ? (
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <FileText className="w-4 h-4 text-sr-blue shrink-0" />
          )}
          <span className={`truncate ${node.type === 'folder' ? 'font-semibold text-sr-navy' : 'font-mono text-sr-ink'}`}>
            {node.name}
          </span>
        </div>
        {node.type === 'file' && (
          <span className="text-[11px] text-sr-muted shrink-0 ml-3">
            {(node.sizeBytes / 1024).toFixed(1)} KB
          </span>
        )}
      </div>
      {node.children?.map((c: any) => (
        <TreeNode key={c.path} node={c} depth={depth + 1} />
      ))}
    </div>
  );
}

export function DrivePage() {
  const [status, setStatus] = useState<any>(null);
  const [tree, setTree] = useState<any[]>([]);
  const [docs, setDocs] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [desc, setDesc] = useState('');

  const load = async () => {
    const [st, tr, dc] = await Promise.all([
      api('/exports/excel-status'),
      api('/exports/drive-tree'),
      api('/documents'),
    ]);
    setStatus(st);
    setTree(tr.tree);
    setDocs(dc);
  };

  useEffect(() => {
    load();
  }, []);

  const syncExcel = async () => {
    setMsg('Syncing multi-sheet Excel database...');
    const res = await api('/exports/sync-excel', { method: 'POST' });
    setMsg(res.warning || `Synced ${res.sheetCount} sheets to drive/${res.relativePath}`);
    load();
  };

  const genWord = async () => {
    setMsg('Generating Word Executive Snapshot (.docx)...');
    const res = await api('/exports/company-report', { method: 'POST' });
    setMsg(`Created drive/${res.storagePath}`);
    load();
  };

  const uploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('category', 'COMPANY');
    fd.append('description', desc);
    const res = await api('/documents/upload', { method: 'POST', body: fd });
    setFile(null);
    setDesc('');
    setMsg(`Uploaded to drive/${res.storagePath}`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
            Module 13 &middot; Drive Storage &amp; Excel Database Mirror
          </div>
          <h1 className="text-2xl font-bold text-sr-navy mt-1">Drive &amp; Excel Database</h1>
          <p className="text-sm text-sr-muted mt-1">
            Multi-sheet Excel workbook (16 styled tabs) + formatted Word (.docx) reports organized like Google Drive.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={syncExcel} className="btn-secondary"><RefreshCw className="w-4 h-4" /> Sync Excel Now</button>
          <a href={downloadUrl('/exports/workbook')} className="btn-secondary"><Download className="w-4 h-4" /> Download .xlsx</a>
          <button onClick={genWord} className="btn-primary"><FileText className="w-4 h-4" /> Generate Word Snapshot</button>
        </div>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      {status && (
        <div className="card p-5 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-emerald-50/70 to-white border-emerald-200">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="w-8 h-8 text-emerald-600" />
            <div>
              <div className="font-bold text-sr-navy">{status.path}</div>
              <div className="text-xs text-sr-muted">
                {status.exists ? `${(status.sizeBytes / 1024).toFixed(1)} KB · Last synced ${fmtDateTime(status.lastSyncedAt)}` : 'Not generated yet'}
              </div>
              {status.googleDriveUrl && (
                <a
                  href={status.googleDriveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-sr-blue underline mt-0.5 inline-block"
                >
                  Open Linked Google Drive Folder ({status.googleDriveFolderId}) &rarr;
                </a>
              )}
            </div>
          </div>
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full">
            Auto-syncs on every write
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h2 className="font-bold text-sr-navy mb-3">Organized Drive Folder Tree</h2>
          <div className="border border-sr-line rounded-xl p-2 max-h-[420px] overflow-y-auto">
            {tree.map((node) => <TreeNode key={node.path} node={node} />)}
          </div>
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h2 className="font-bold text-sr-navy mb-3">Upload Company Document</h2>
            <form onSubmit={uploadDoc} className="space-y-3">
              <input type="file" className="input" onChange={(e) => setFile(e.target.files?.[0] || null)} required />
              <input className="input" placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
              <button type="submit" className="btn-primary"><Upload className="w-4 h-4" /> Save to Drive</button>
            </form>
          </div>

          <div className="card overflow-hidden">
            <div className="px-5 py-3 border-b border-sr-line font-bold text-sr-navy text-sm">
              Indexed Documents ({docs.length})
            </div>
            <div className="divide-y divide-sr-line max-h-60 overflow-y-auto">
              {docs.map((d) => (
                <div key={d.id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-sr-navy truncate">{d.originalName}</div>
                    <div className="text-[10px] font-mono text-sr-muted truncate">drive/{d.storagePath}</div>
                  </div>
                  <a href={downloadUrl(`/documents/${d.id}/download`)} className="text-sr-blue font-semibold shrink-0">Download</a>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
