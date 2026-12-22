import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Download, RotateCcw, Send, Upload } from 'lucide-react';
import { api, downloadUrl, fmtDate, fmtDateTime } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Badge } from '../components/Ui';

export function TaskDetailPage() {
  const { id } = useParams();
  const { user, isExecutive } = useAuth();
  const [task, setTask] = useState<any>(null);
  const [msg, setMsg] = useState('');

  // Submission state
  const [notes, setNotes] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [driveLink, setDriveLink] = useState('');
  const [files, setFiles] = useState<FileList | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Review state
  const [feedback, setFeedback] = useState('');

  // Comment state
  const [comment, setComment] = useState('');

  const load = async () => {
    const res = await api(`/tasks/${id}`);
    setTask(res);
  };

  useEffect(() => {
    load();
  }, [id]);

  if (!task) return <div className="p-8 text-sm text-sr-muted">Loading task...</div>;

  const myMember = task.project.members.find((m: any) => m.userId === user?.id);
  const canReview =
    isExecutive ||
    myMember?.canReview ||
    task.reviewerId === user?.id ||
    task.assignedById === user?.id;

  const submitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('notes', notes);
      fd.append('githubUrl', githubUrl);
      fd.append('driveLink', driveLink);
      if (files) {
        Array.from(files).forEach((f) => fd.append('files', f));
      }
      await api(`/tasks/${task.id}/submissions`, {
        method: 'POST',
        body: fd,
      });
      setNotes('');
      setGithubUrl('');
      setDriveLink('');
      setFiles(null);
      setMsg('New version uploaded to Drive, reviewer notified, and Excel DB synced.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const reviewSub = async (subId: string, decision: 'APPROVED' | 'REVISION_REQUIRED') => {
    try {
      const res = await api(`/tasks/${task.id}/submissions/${subId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, feedback }),
      });
      setFeedback('');
      setMsg(`Submission marked ${decision}. Project progress recalculated to ${res.projectProgress}%.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const addComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) return;
    await api(`/tasks/${task.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: comment }),
    });
    setComment('');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="card p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-mono font-bold text-sr-blue">
            <Link to={`/projects/${task.project.id}`} className="hover:underline">
              {task.project.projectCode}
            </Link>{' '}
            / {task.taskCode}
          </div>
          <div className="flex gap-2">
            <Badge status={task.priority} />
            <Badge status={task.status} />
          </div>
        </div>
        <h1 className="text-2xl font-bold text-sr-navy">{task.title}</h1>
        <p className="text-sm text-sr-muted whitespace-pre-line">{task.description}</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-sr-line text-xs">
          <div><span className="text-sr-muted block">Assigned By</span><b className="text-sr-navy">{task.assignedBy.fullName}</b></div>
          <div><span className="text-sr-muted block">Assignee(s)</span><b className="text-sr-navy">{task.assignees.map((a: any) => a.user.fullName).join(', ')}</b></div>
          <div><span className="text-sr-muted block">Reviewer</span><b className="text-sr-navy">{task.reviewer?.fullName || '—'}</b></div>
          <div><span className="text-sr-muted block">Deadline</span><b className="text-sr-navy">{fmtDate(task.deadline)}</b></div>
        </div>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Submit Work + Version History */}
        <div className="lg:col-span-2 space-y-6">
          <div className="card p-6">
            <h2 className="font-bold text-sr-navy mb-4 flex items-center gap-2">
              <Upload className="w-4 h-4 text-sr-blue" />
              Submit New Work Version
            </h2>
            <form onSubmit={submitWork} className="space-y-3">
              <div>
                <label className="label">Progress / Output Notes</label>
                <textarea rows={3} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Describe what you built, tested, or attached..." />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">GitHub Repository URL</label>
                  <input className="input" value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/..." />
                </div>
                <div>
                  <label className="label">External Drive / Demo Link</label>
                  <input className="input" value={driveLink} onChange={(e) => setDriveLink(e.target.value)} placeholder="https://..." />
                </div>
              </div>
              <div>
                <label className="label">Attach Files (saved into drive/Projects/{task.project.projectCode}/Submissions/{task.taskCode}/)</label>
                <input
                  type="file"
                  multiple
                  className="input"
                  onChange={(e) => setFiles(e.target.files)}
                />
              </div>
              <button type="submit" disabled={submitting} className="btn-primary">
                <Upload className="w-4 h-4" />
                {submitting ? 'Uploading...' : 'Submit Version for Review'}
              </button>
            </form>
          </div>

          <div className="card overflow-hidden">
            <div className="px-6 py-4 border-b border-sr-line">
              <h2 className="font-bold text-sr-navy">Submission Version History ({task.submissions.length})</h2>
            </div>
            <div className="divide-y divide-sr-line">
              {task.submissions.length === 0 ? (
                <div className="p-6 text-xs text-sr-muted">No submissions uploaded yet.</div>
              ) : (
                task.submissions.map((sub: any) => (
                  <div key={sub.id} className="p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-bold text-sr-navy">Version v{sub.versionNumber}</span>
                        <span className="text-xs text-sr-muted ml-2">by {sub.submittedBy.fullName} · {fmtDateTime(sub.createdAt)}</span>
                      </div>
                      <Badge status={sub.status} />
                    </div>
                    {sub.notes && <p className="text-xs text-sr-ink whitespace-pre-line">{sub.notes}</p>}
                    <div className="flex flex-wrap gap-3 text-xs">
                      {sub.githubUrl && (
                        <a href={sub.githubUrl} target="_blank" rel="noreferrer" className="text-sr-blue underline">GitHub Repo</a>
                      )}
                      {sub.driveLink && (
                        <a href={sub.driveLink} target="_blank" rel="noreferrer" className="text-sr-blue underline">External Link</a>
                      )}
                    </div>
                    {sub.files.length > 0 && (
                      <div className="space-y-1.5">
                        {sub.files.map((sf: any) => (
                          <div key={sf.id} className="flex items-center justify-between bg-sr-soft border border-sr-line rounded-lg px-3 py-2 text-xs">
                            <span className="font-mono truncate">{sf.document.originalName}</span>
                            <a href={downloadUrl(`/documents/${sf.document.id}/download`)} className="text-sr-blue font-semibold inline-flex items-center gap-1 shrink-0">
                              <Download className="w-3.5 h-3.5" /> Download
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                    {sub.feedback && (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                        <b>Reviewer feedback ({sub.reviewer?.fullName || 'Reviewer'}):</b> {sub.feedback}
                      </div>
                    )}
                    {canReview && sub.status === 'SUBMITTED' && (
                      <div className="pt-2 border-t border-sr-line space-y-2">
                        <textarea
                          rows={2}
                          className="input"
                          placeholder="Add review feedback before approving or requesting revision..."
                          value={feedback}
                          onChange={(e) => setFeedback(e.target.value)}
                        />
                        <div className="flex flex-wrap gap-2">
                          <button onClick={() => reviewSub(sub.id, 'APPROVED')} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
                            <CheckCircle2 className="w-4 h-4" /> Approve &amp; Complete
                          </button>
                          <button onClick={() => reviewSub(sub.id, 'REVISION_REQUIRED')} className="btn-secondary text-rose-700 border-rose-200 hover:bg-rose-50">
                            <RotateCcw className="w-4 h-4" /> Request Revision
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Discussion Thread */}
        <div className="card p-5 flex flex-col max-h-[650px]">
          <h2 className="font-bold text-sr-navy mb-3">Discussion Thread</h2>
          <div className="flex-1 overflow-y-auto space-y-3 mb-4 pr-1">
            {task.comments.length === 0 ? (
              <div className="text-xs text-sr-muted">No comments yet.</div>
            ) : (
              task.comments.map((c: any) => (
                <div key={c.id} className="bg-sr-soft rounded-xl p-3">
                  <div className="flex justify-between text-[11px] font-bold text-sr-navy">
                    <span>{c.author.fullName}</span>
                    <span className="text-sr-muted font-normal">{fmtDateTime(c.createdAt)}</span>
                  </div>
                  <div className="text-xs text-sr-ink mt-1 whitespace-pre-line">{c.body}</div>
                </div>
              ))
            )}
          </div>
          <form onSubmit={addComment} className="flex gap-2">
            <input className="input" placeholder="Write a comment..." value={comment} onChange={(e) => setComment(e.target.value)} />
            <button type="submit" className="btn-primary px-3"><Send className="w-4 h-4" /></button>
          </form>
        </div>
      </div>
    </div>
  );
}
