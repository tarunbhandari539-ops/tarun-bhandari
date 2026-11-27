import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  LogOut,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type {
  AdminUpdateRecord,
  ComplaintRecord,
  ComplaintStatus,
  DashboardSummary,
  HazardCategory,
  HospitalRecord,
  SeverityLevel,
} from '../types';
import { HazardMap } from './HazardMap';
import {
  AmbulanceRiskText,
  SeverityIndicator,
  StatusIndicator,
} from './StatusText';

interface AdminDashboardViewProps {
  adminToken: string | null;
  onSetAdminToken: (token: string | null) => void;
  summary: DashboardSummary | null;
  complaints: ComplaintRecord[];
  hospitals: HospitalRecord[];
  onRefreshData: () => Promise<void>;
  onStatusUpdated: (complaint: ComplaintRecord, update: AdminUpdateRecord) => void;
}

const STATUSES: ComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'Assigned to Municipal Team',
  'Resolved',
];

const SEVERITIES: SeverityLevel[] = ['Critical', 'High', 'Medium', 'Low'];
const CATEGORIES: HazardCategory[] = [
  'Pothole',
  'Road Crack',
  'Damaged Road Surface',
  'Waterlogging',
  'Other Hazard',
];

export function AdminDashboardView({
  adminToken,
  onSetAdminToken,
  summary,
  complaints,
  hospitals,
  onRefreshData,
  onStatusUpdated,
}: AdminDashboardViewProps) {
  const [authStatus, setAuthStatus] = useState<{
    configuredViaEnv: boolean;
    needsInitialClaim: boolean;
  } | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [severityFilter, setSeverityFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected complaint detail & status editor
  const [selectedId, setSelectedId] = useState<string | null>(
    complaints[0]?.id || null
  );
  const [nextStatus, setNextStatus] = useState<ComplaintStatus>('Under Review');
  const [adminNote, setAdminNote] = useState('');
  const [updating, setUpdating] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/auth-status')
      .then((r) => r.json())
      .then((d) => setAuthStatus(d))
      .catch(() => {
        setAuthStatus({ configuredViaEnv: false, needsInitialClaim: false });
      });
  }, [adminToken]);

  const filteredComplaints = useMemo(() => {
    return complaints.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (severityFilter !== 'All' && c.severity !== severityFilter) return false;
      if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hit =
          c.id.toLowerCase().includes(q) ||
          c.location.address.toLowerCase().includes(q) ||
          c.nearestHospitalName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [complaints, statusFilter, severityFilter, categoryFilter, searchQuery]);

  const selectedComplaint = useMemo(
    () =>
      complaints.find((c) => c.id === selectedId) ||
      filteredComplaints[0] ||
      null,
    [complaints, filteredComplaints, selectedId]
  );

  useEffect(() => {
    if (selectedComplaint) {
      setNextStatus(selectedComplaint.status);
    }
  }, [selectedComplaint?.id]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    const endpoint = authStatus?.needsInitialClaim
      ? '/api/admin/claim'
      : '/api/admin/login';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed.');
      }
      onSetAdminToken(data.token);
      setPasscodeInput('');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to sign in.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComplaint || !adminToken) return;
    setUpdating(true);
    setUpdateMsg(null);
    try {
      const res = await fetch(
        `/api/complaints/${encodeURIComponent(selectedComplaint.id)}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            status: nextStatus,
            note: adminNote.trim(),
          }),
        }
      );
      const data = await res.json();
      if (res.status === 401) {
        onSetAdminToken(null);
        throw new Error(data.error || 'Session expired. Please sign in again.');
      }
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update status.');
      }
      if (data.complaint && data.update) {
        onStatusUpdated(data.complaint, data.update);
      }
      setAdminNote('');
      setUpdateMsg(`Updated ${selectedComplaint.id} to "${nextStatus}".`);
      await onRefreshData();
    } catch (err) {
      setUpdateMsg(
        err instanceof Error ? err.message : 'Status update failed.'
      );
    } finally {
      setUpdating(false);
    }
  };

  if (!adminToken) {
    const isClaim = Boolean(authStatus?.needsInitialClaim);
    return (
      <section className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-7">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F2942] text-white">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0F2942]">
              {isClaim ? 'Set Up Administrator Passcode' : 'Administrator Sign-In'}
            </h2>
            <p className="text-xs text-slate-500">
              {isClaim
                ? 'First-run setup: claim the administrator passcode for this workspace.'
                : 'Authorized municipal & emergency coordinators only.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              {isClaim ? 'Choose Admin Passcode (min 6 chars)' : 'Administrator Passcode'}
            </label>
            <input
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Enter passcode"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-[#0D9488] focus:outline-none"
              required
            />
          </div>

          {authError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={authLoading}
            className="min-h-[44px] w-full rounded-lg bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173a5e] disabled:opacity-60"
          >
            {authLoading
              ? 'Verifying...'
              : isClaim
              ? 'Claim Admin Access & Enter'
              : 'Sign In to Admin Dashboard'}
          </button>
        </form>
      </section>
    );
  }

  const maxDistCount = Math.max(
    1,
    ...(summary?.hazardDistribution.map((d) => d.count) || [1])
  );

  return (
    <div className="space-y-6">
      {/* Top Admin Header & Sign Out */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-[#0D9488]" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-[#0F2942]">
              Municipal &amp; Emergency Admin Console
            </h2>
            <p className="text-xs text-slate-500">
              Review road hazard reports, verify hospital corridor risks, and dispatch status updates
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSetAdminToken(null)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* 4 Admin Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs font-medium text-slate-500">
            Total Complaints
          </span>
          <p className="mt-2 font-mono text-3xl font-bold text-[#0F2942] tabular-nums">
            {summary?.totalComplaints ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs font-medium text-slate-500">
            Pending Complaints
          </span>
          <p className="mt-2 font-mono text-3xl font-bold text-amber-700 tabular-nums">
            {summary?.pendingComplaints ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs font-medium text-slate-500">
            High-Priority Hazards
          </span>
          <p className="mt-2 font-mono text-3xl font-bold text-red-700 tabular-nums">
            {summary?.highPriorityHazards ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs font-medium text-slate-500">
            Resolved Complaints
          </span>
          <p className="mt-2 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
            {summary?.resolvedComplaints ?? 0}
          </p>
        </div>
      </div>

      {/* Hazard Distribution & Healthcare Risk Map */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <h3 className="text-sm font-bold text-[#0F2942]">
            Road Hazard Distribution
          </h3>
          <div className="mt-4 space-y-3.5">
            {(summary?.hazardDistribution || []).map((item) => {
              const pct = Math.round((item.count / maxDistCount) * 100);
              return (
                <div key={item.category} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700">
                      {item.category}
                    </span>
                    <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                      {item.count}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#0D9488]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <h3 className="mb-3 text-sm font-bold text-[#0F2942]">
            Healthcare Access Risk Map
          </h3>
          <HazardMap
            hospitals={hospitals}
            complaints={filteredComplaints}
            selectedComplaintId={selectedComplaint?.id}
            onSelectComplaint={(c) => setSelectedId(c.id)}
            heightClass="h-[260px]"
          />
        </section>
      </div>

      {/* Complaint Filtering, List & Detail Editor */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="space-y-3 border-b border-slate-200 p-5">
            <h3 className="text-sm font-bold text-[#0F2942]">
              Complaint Queue ({filteredComplaints.length})
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID / road..."
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs focus:border-[#0D9488] focus:outline-none"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
              >
                <option value="All">All Statuses</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
              >
                <option value="All">All Severities</option>
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
              >
                <option value="All">All Hazards</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-200 max-h-[480px] overflow-y-auto">
            {filteredComplaints.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No complaints match the selected filters.
              </div>
            ) : (
              filteredComplaints.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(c.id);
                    setUpdateMsg(null);
                  }}
                  className={`block w-full p-4 text-left transition-colors hover:bg-slate-50 ${
                    selectedComplaint?.id === c.id ? 'bg-teal-50/60' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                      {c.id} · {c.category}
                    </span>
                    <StatusIndicator status={c.status} />
                  </div>
                  <p className="mt-1 truncate text-xs font-semibold text-slate-900">
                    {c.location.address}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <SeverityIndicator severity={c.severity} />
                    <AmbulanceRiskText risk={c.ambulanceAccessRisk} />
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Selected Complaint Detail & Status Update */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          {selectedComplaint ? (
            <div className="space-y-4">
              <div className="border-b border-slate-200 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#0F2942] tabular-nums">
                    {selectedComplaint.id}
                  </span>
                  <StatusIndicator status={selectedComplaint.status} />
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-900">
                  {selectedComplaint.category} ({selectedComplaint.severity})
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {selectedComplaint.location.address}
                </p>
              </div>

              {selectedComplaint.imageUrl && (
                <img
                  src={selectedComplaint.imageUrl}
                  alt={`Hazard photo for ${selectedComplaint.id}`}
                  referrerPolicy="no-referrer"
                  className="h-40 w-full rounded-lg border border-slate-200 object-cover"
                />
              )}

              <div className="space-y-2 text-xs text-slate-700">
                <p>
                  <span className="font-semibold text-slate-900">Report:</span>{' '}
                  {selectedComplaint.description}
                </p>
                <p>
                  <span className="font-semibold text-slate-900">
                    Nearest Hospital:
                  </span>{' '}
                  {selectedComplaint.nearestHospitalName} (
                  {selectedComplaint.distanceToHospitalKm} km)
                </p>
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-slate-600">
                  {selectedComplaint.ambulanceImpactNote}
                </p>
              </div>

              <form
                onSubmit={handleUpdateStatus}
                className="space-y-3 border-t border-slate-200 pt-4"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Update Complaint Status
                  </label>
                  <select
                    value={nextStatus}
                    onChange={(e) =>
                      setNextStatus(e.target.value as ComplaintStatus)
                    }
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Municipal Update Note
                  </label>
                  <textarea
                    rows={2}
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="e.g. Dispatched Zone-2 asphalt crew for emergency repair..."
                    className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-[#0D9488] focus:outline-none"
                  />
                </div>

                {updateMsg && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{updateMsg}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={updating}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0b7a6f] disabled:opacity-60"
                >
                  <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{updating ? 'Saving Update...' : 'Save Status Update'}</span>
                </button>
              </form>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Select a complaint from the queue to view details and update status.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
