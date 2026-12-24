const TOKEN_KEY = 'sr_access_token';
const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    const ct = res.headers.get('content-type') || '';
    if (res.status === 404 && !ct.includes('application/json')) {
      throw new Error(
        'Backend API is not connected on this domain yet (404). Deploy backend/ and set VITE_API_URL in Vercel, or run locally.',
      );
    }
    try {
      const data = await res.json();
      message = Array.isArray(data.message)
        ? data.message.join(', ')
        : data.message || message;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return res.json();
}

export function downloadUrl(path: string): string {
  const token = getToken();
  const sep = path.includes('?') ? '&' : '?';
  return `${API_BASE}${path}${token ? `${sep}token=${encodeURIComponent(token)}` : ''}`;
}

export function fmtDate(value?: string | null): string {
  if (!value) return '—';
  return value.slice(0, 10);
}

export function fmtDateTime(value?: string | null): string {
  if (!value) return '—';
  return value.replace('T', ' ').slice(0, 16);
}

export function statusColor(status: string): string {
  switch (status) {
    case 'COMPLETED':
    case 'APPROVED':
    case 'ACTIVE':
    case 'SENT':
    case 'ACCEPTED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'IN_PROGRESS':
    case 'ASSIGNED':
    case 'CONTACTED':
    case 'DISCUSSION':
    case 'PROPOSAL_SENT':
      return 'bg-sky-50 text-sr-blue border-sky-200';
    case 'SUBMITTED_FOR_REVIEW':
    case 'SUBMITTED':
    case 'REVIEW':
    case 'NEW':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'REVISION_REQUIRED':
    case 'URGENT':
    case 'REJECTED':
    case 'FAILED':
    case 'SUSPENDED':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export function humanize(text: string): string {
  return (text || '').replace(/_/g, ' ');
}
