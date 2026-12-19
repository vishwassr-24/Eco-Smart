import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { AlertSeverity, LocationStatus, ReadingSource } from '../types/api';
import { getAqiStyle } from '../lib/aqi';

export function cn(...inputs: Array<string | undefined | null | false>) {
  return twMerge(clsx(inputs));
}

export function AqiBadge({ aqi }: { aqi: number }) {
  const style = getAqiStyle(aqi);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        style.badgeClass
      )}
    >
      <span className={cn('h-2 w-2 rounded-full', style.dotColor)} aria-hidden="true" />
      <span>
        {aqi} · {style.shortLabel}
      </span>
    </span>
  );
}

export function SourceBadge({ source }: { source: ReadingSource | 'SYSTEM_TEST' }) {
  if (source === 'SIMULATED') {
    return (
      <span
        className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-sky-800"
        title="Simulated environmental reading for demonstration"
      >
        SIMULATED
      </span>
    );
  }
  if (source === 'SYSTEM_TEST') {
    return (
      <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-800">
        SYSTEM TEST
      </span>
    );
  }
  if (source === 'MANUAL') {
    return (
      <span className="inline-flex items-center rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-violet-800">
        MANUAL ADMIN
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
      SENSOR
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  const styles: Record<AlertSeverity, string> = {
    CRITICAL: 'border-rose-300 bg-rose-50 text-rose-800',
    WARNING: 'border-amber-300 bg-amber-50 text-amber-800',
    TEST: 'border-indigo-300 bg-indigo-50 text-indigo-800',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        styles[severity]
      )}
    >
      {severity}
    </span>
  );
}

export function LocationStatusBadge({ status }: { status: LocationStatus }) {
  const styles: Record<LocationStatus, string> = {
    ACTIVE: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    MAINTENANCE: 'border-amber-200 bg-amber-50 text-amber-800',
    INACTIVE: 'border-slate-200 bg-slate-100 text-slate-600',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold',
        styles[status]
      )}
    >
      {status}
    </span>
  );
}
