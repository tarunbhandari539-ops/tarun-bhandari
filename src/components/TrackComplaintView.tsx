import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileImage,
  Loader2,
  MapPin,
  Search,
  Wrench,
} from 'lucide-react';
import type {
  AdminUpdateRecord,
  ComplaintRecord,
  ComplaintStatus,
  HospitalRecord,
} from '../types';
import { loadLocalStore, saveLocalComplaintUpdates } from '../utils/localStore';
import { HazardMap } from './HazardMap';
import {
  AmbulanceRiskText,
  SeverityIndicator,
  StatusIndicator,
} from './StatusText';

interface TrackComplaintViewProps {
  initialComplaintId?: string | null;
  recentComplaints: ComplaintRecord[];
  hospitals: HospitalRecord[];
}

const STATUS_STEPS: ComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'Assigned to Municipal Team',
  'Resolved',
];

export function TrackComplaintView({
  initialComplaintId,
  recentComplaints,
  hospitals,
}: TrackComplaintViewProps) {
  const [queryId, setQueryId] = useState(
    initialComplaintId || recentComplaints[0]?.id || 'RC-2026-1042'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<ComplaintRecord | null>(null);
  const [updates, setUpdates] = useState<AdminUpdateRecord[]>([]);
  const [imgBroken, setImgBroken] = useState(false);

  const fetchComplaint = async (idToFetch: string) => {
    const clean = idToFetch.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setImgBroken(false);

    try {
      const res = await fetch(`/api/complaints/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Complaint not found.');
      }
      setRecord(data.complaint);
      const serverUpdates = (data.updates || []) as AdminUpdateRecord[];
      setUpdates(serverUpdates);
      saveLocalComplaintUpdates(data.complaint.id, serverUpdates);
    } catch (err) {
      // Fallback to localStorage / in-memory recentComplaints if available
      const local = loadLocalStore();
      const targetUpper = clean.toUpperCase();
      const localMatch =
        recentComplaints.find((c) => c.id.toUpperCase() === targetUpper) ||
        local.complaints.find((c) => c.id.toUpperCase() === targetUpper);

      if (localMatch) {
        setRecord(localMatch);
        setUpdates(
          local.updatesById[targetUpper] || [
            {
              id: `UPD-${localMatch.id}-LOCAL`,
              complaintId: localMatch.id,
              previousStatus: 'Submitted',
              newStatus: localMatch.status,
              note: 'Loaded from local saved storage.',
              updatedBy: 'AI RoadCare Storage',
              updatedAt: localMatch.updatedAt,
            },
          ]
        );
      } else {
        setRecord(null);
        setUpdates([]);
        setError(
          err instanceof Error ? err.message : 'Unable to find that Complaint ID.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialComplaintId) {
      setQueryId(initialComplaintId);
      void fetchComplaint(initialComplaintId);
    } else if (recentComplaints[0]?.id && !record) {
      void fetchComplaint(recentComplaints[0].id);
    }
  }, [initialComplaintId]);

  // Keep currently viewed record synced automatically if updated in Admin Dashboard
  useEffect(() => {
    if (!record) return;
    const updated = recentComplaints.find(
      (c) => c.id.toUpperCase() === record.id.toUpperCase()
    );
    if (updated && updated.updatedAt !== record.updatedAt) {
      void fetchComplaint(updated.id);
    }
  }, [recentComplaints]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchComplaint(queryId);
  };

  const currentStepIndex = record ? STATUS_STEPS.indexOf(record.status) : -1;

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-[#0F2942]">
          Track Complaint Status
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Enter your Complaint ID to view submitted details, AI image analysis, location pin, and municipal update history.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={queryId}
            onChange={(e) => setQueryId(e.target.value)}
            placeholder="Enter Complaint ID (e.g. RC-2026-1042)"
            className="min-h-[44px] flex-1 rounded-lg border border-slate-300 px-4 font-mono text-sm focus:border-[#0D9488] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0F2942] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#173a5e] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{loading ? 'Searching...' : 'Track Status'}</span>
          </button>
        </form>

        {recentComplaints.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Quick lookup:</span>
            {recentComplaints.slice(0, 5).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setQueryId(c.id);
                  void fetchComplaint(c.id);
                }}
                className="font-mono font-semibold text-[#0F2942] underline hover:text-[#0D9488]"
              >
                {c.id}
              </button>
            ))}
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          {error}
        </div>
      )}

      {!loading && !error && !record && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Enter a Complaint ID above to inspect its status and update timeline.
        </div>
      )}

      {record && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Complaint Details & Timeline */}
          <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                  {record.id} · {new Date(record.createdAt).toLocaleString()}
                  {record.isDemo ? ' · Demonstration Record' : ''}
                </p>
                <h3 className="mt-1 text-xl font-bold text-[#0F2942]">
                  {record.category} — {record.location.address}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Reported by: {record.reporterName} ({record.reporterRole})
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <StatusIndicator status={record.status} />
                <SeverityIndicator severity={record.severity} />
              </div>
            </div>

            {/* 4-Step Progress Tracker */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              {STATUS_STEPS.map((step, index) => {
                const completed = index <= currentStepIndex;
                const Icon =
                  step === 'Resolved'
                    ? CheckCircle2
                    : step === 'Assigned to Municipal Team'
                    ? Wrench
                    : Clock;
                return (
                  <div
                    key={step}
                    className={`rounded-lg border p-3 text-xs ${
                      completed
                        ? 'border-[#0D9488] bg-teal-50/50 font-semibold text-[#0F2942]'
                        : 'border-slate-200 bg-slate-50 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{step}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-4 text-sm text-slate-700">
              <div>
                <h4 className="text-xs font-semibold text-slate-500">
                  Complaint Details
                </h4>
                <p className="mt-1">{record.description}</p>
              </div>

              {record.voiceTranscript && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-500">
                    Voice Transcript
                  </h4>
                  <p className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs italic text-slate-700">
                    "{record.voiceTranscript}"
                  </p>
                </div>
              )}

              {record.visionAnalysis && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#0F2942]">
                    <span>AI Image Analysis ({record.visionAnalysis.detectedHazardType})</span>
                    <span>Confidence: {record.visionAnalysis.confidenceIndicator}</span>
                  </div>
                  <p className="mt-1.5 text-slate-700">
                    {record.visionAnalysis.aiExplanation}
                  </p>
                  <p className="mt-1.5 text-amber-900">
                    Limitation: {record.visionAnalysis.uncertaintyNote}
                  </p>
                  <p className="mt-1 font-medium text-[#0D9488]">
                    Recommended Verification: {record.visionAnalysis.recommendedVerificationAction}
                  </p>
                </div>
              )}

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F2942]">
                    Estimated Hospital Proximity Impact
                  </span>
                  <AmbulanceRiskText risk={record.ambulanceAccessRisk} />
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  {record.ambulanceImpactNote}
                </p>
              </div>

              {record.imageUrl && (
                <div>
                  <h4 className="mb-1.5 text-xs font-semibold text-slate-500">
                    Submitted Road Image
                  </h4>
                  {imgBroken ? (
                    <div className="flex h-40 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 text-xs text-slate-500">
                      <FileImage className="h-4 w-4" aria-hidden="true" />
                      <span>Road inspection image unavailable</span>
                    </div>
                  ) : (
                    <img
                      src={record.imageUrl}
                      alt={`Road hazard photo for ${record.id}`}
                      referrerPolicy="no-referrer"
                      onError={() => setImgBroken(true)}
                      className="h-56 w-full rounded-xl border border-slate-200 object-cover"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Complaint History & Status Updates */}
            <div className="border-t border-slate-200 pt-5">
              <h4 className="text-sm font-bold text-[#0F2942]">
                Complaint History &amp; Status Updates ({updates.length})
              </h4>
              <div className="mt-3 space-y-3">
                {updates.map((upd) => (
                  <div
                    key={upd.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#0F2942]">
                      <span>
                        {upd.previousStatus !== upd.newStatus
                          ? `${upd.previousStatus} → ${upd.newStatus}`
                          : `Status: ${upd.newStatus}`}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {new Date(upd.updatedAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">{upd.note}</p>
                    <p className="mt-1 text-slate-500">Updated by: {upd.updatedBy}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Right: Reported Map Pin */}
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F2942]">
                Reported Location Pin
              </h3>
              <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-600 tabular-nums">
                <MapPin className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
                {record.location.lat}, {record.location.lng} ({record.location.source.toUpperCase()})
              </span>
            </div>

            <HazardMap
              hospitals={hospitals}
              complaints={[record]}
              selectedComplaintId={record.id}
              heightClass="h-[360px]"
            />
          </section>
        </div>
      )}
    </div>
  );
}
