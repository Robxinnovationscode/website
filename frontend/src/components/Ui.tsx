import React from 'react';
import { humanize, statusColor } from '../lib/api';

export function Badge({
  children,
  status,
  className = '',
}: {
  children?: React.ReactNode;
  status?: string;
  className?: string;
}) {
  const tone = status ? statusColor(status) : 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${tone} ${className}`}
    >
      {children ?? humanize(status || '')}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  sub,
  accent = 'blue',
  icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  accent?: 'blue' | 'navy' | 'amber' | 'green' | 'rose';
  icon?: React.ReactNode;
}) {
  const colors: Record<string, string> = {
    blue: 'bg-sr-tint text-sr-blue',
    navy: 'bg-slate-100 text-sr-navy',
    amber: 'bg-amber-50 text-amber-700',
    green: 'bg-emerald-50 text-emerald-700',
    rose: 'bg-rose-50 text-rose-700',
  };
  return (
    <div className="card p-5 flex items-start justify-between gap-3">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-sr-muted">
          {label}
        </div>
        <div className="mt-2 text-3xl font-bold text-sr-navy tabular-nums">
          {value}
        </div>
        {sub && <div className="mt-1 text-xs text-sr-muted">{sub}</div>}
      </div>
      {icon && (
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${colors[accent]}`}>
          {icon}
        </div>
      )}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sr-navy/50 backdrop-blur-sm">
      <div className={`bg-white rounded-2xl shadow-2xl w-full ${maxWidth} max-h-[90vh] flex flex-col border border-sr-line`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-sr-line">
          <h3 className="text-lg font-bold text-sr-navy">{title}</h3>
          <button
            onClick={onClose}
            className="text-sr-muted hover:text-sr-navy text-xl leading-none px-2 py-1"
            aria-label="Close"
          >
            &times;
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ProgressBar({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent || 0));
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex-1 h-2 bg-sr-soft rounded-full overflow-hidden border border-sr-line">
        <div
          className="h-full bg-gradient-to-r from-sr-blue to-sr-amber rounded-full transition-all duration-300"
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="text-xs font-bold text-sr-navy tabular-nums w-11 text-right">
        {clamped.toFixed(0)}%
      </span>
    </div>
  );
}
