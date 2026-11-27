import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type {
  AmbulanceRiskLevel,
  ComplaintStatus,
  SeverityLevel,
} from '../types';

export function SeverityIndicator({ severity }: { severity: SeverityLevel }) {
  const styles: Record<SeverityLevel, string> = {
    Critical: 'text-red-700',
    High: 'text-orange-700',
    Medium: 'text-amber-700',
    Low: 'text-teal-700',
  };

  const Icon =
    severity === 'Critical' || severity === 'High'
      ? ShieldAlert
      : severity === 'Medium'
      ? AlertTriangle
      : AlertCircle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${styles[severity]}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{severity} Severity</span>
    </span>
  );
}

export function StatusIndicator({ status }: { status: ComplaintStatus }) {
  const styles: Record<ComplaintStatus, string> = {
    Submitted: 'text-slate-700',
    'Under Review': 'text-amber-700',
    'Assigned to Municipal Team': 'text-[#0F2942]',
    Resolved: 'text-emerald-700',
  };

  const Icon =
    status === 'Resolved'
      ? CheckCircle2
      : status === 'Assigned to Municipal Team'
      ? Wrench
      : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${styles[status]}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function AmbulanceRiskText({ risk }: { risk: AmbulanceRiskLevel }) {
  const styles: Record<AmbulanceRiskLevel, string> = {
    High: 'text-red-700 font-semibold',
    Moderate: 'text-amber-700 font-semibold',
    Low: 'text-teal-700 font-medium',
  };
  return <span className={`text-xs ${styles[risk]}`}>{risk} Corridor Risk</span>;
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
