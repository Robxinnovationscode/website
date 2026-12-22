import React, { useEffect, useState } from 'react';
import { Pin, Send } from 'lucide-react';
import { api, fmtDateTime } from '../lib/api';
import { useAuth } from '../lib/auth';

export function WorkspacePage() {
  const { isExecutive } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
  const [channel, setChannel] = useState('COMPANY');
  const [messages, setMessages] = useState<any[]>([]);
  const [body, setBody] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  const loadMsgs = (ch: string) => api(`/workspace/messages?channel=${encodeURIComponent(ch)}`).then(setMessages);

  useEffect(() => {
    api('/projects').then(setProjects);
  }, []);

  useEffect(() => {
    loadMsgs(channel);
  }, [channel]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    await api('/workspace/messages', {
      method: 'POST',
      body: JSON.stringify({
        channel,
        projectId: channel.startsWith('PROJECT:') ? channel.slice(8) : undefined,
        body,
        linkUrl: linkUrl || undefined,
      }),
    });
    setBody('');
    setLinkUrl('');
    loadMsgs(channel);
  };

  const togglePin = async (id: string) => {
    await api(`/workspace/messages/${id}/pin`, { method: 'PATCH' });
    loadMsgs(channel);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
          Module 14 &middot; Internal Collaboration
        </div>
        <h1 className="text-2xl font-bold text-sr-navy mt-1">Company &amp; Project Workspace</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="card p-3 space-y-1 self-start">
          <button
            onClick={() => setChannel('COMPANY')}
            className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold ${channel === 'COMPANY' ? 'bg-sr-blue text-white' : 'hover:bg-sr-soft text-sr-navy'}`}
          >
            # company-announcements
          </button>
          {projects.map((p) => (
            <button
              key={p.id}
              onClick={() => setChannel(`PROJECT:${p.id}`)}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold truncate ${channel === `PROJECT:${p.id}` ? 'bg-sr-blue text-white' : 'hover:bg-sr-soft text-sr-navy'}`}
            >
              # {p.projectCode}
            </button>
          ))}
        </div>

        <div className="lg:col-span-3 card p-5 space-y-4">
          <form onSubmit={send} className="space-y-2 border-b border-sr-line pb-4">
            <textarea rows={2} className="input" placeholder="Share an update, evaluation result, or announcement..." value={body} onChange={(e) => setBody(e.target.value)} required />
            <div className="flex flex-wrap gap-2">
              <input className="input flex-1" placeholder="Optional GitHub / Drive / Doc link" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
              <button type="submit" className="btn-primary"><Send className="w-4 h-4" /> Post</button>
            </div>
          </form>

          <div className="space-y-3 max-h-[500px] overflow-y-auto">
            {messages.length === 0 ? (
              <div className="text-xs text-sr-muted py-6 text-center">No messages in this channel yet.</div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`rounded-xl p-4 border ${m.isPinned ? 'bg-amber-50/70 border-amber-200' : 'bg-sr-soft/50 border-sr-line'}`}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div>
                      <b className="text-sr-navy">{m.author.fullName}</b>
                      <span className="text-sr-muted ml-2">{m.author.employeeProfile?.designation || m.author.accountType}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-sr-muted">{fmtDateTime(m.createdAt)}</span>
                      {isExecutive && (
                        <button onClick={() => togglePin(m.id)} className="text-sr-muted hover:text-sr-amber" title="Toggle pin">
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-sm text-sr-ink mt-1.5 whitespace-pre-line">{m.body}</div>
                  {m.linkUrl && (
                    <a href={m.linkUrl} target="_blank" rel="noreferrer" className="text-xs text-sr-blue underline mt-1 inline-block">
                      {m.linkUrl}
                    </a>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
