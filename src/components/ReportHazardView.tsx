import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  Mic,
  Camera,
} from 'lucide-react';
import { RAICHUR_PRESET_LOCATIONS, type ReportDraft } from '../draft';
import type {
  AppPage,
  ComplaintRecord,
  DuplicateWarning,
  HazardCategory,
  HospitalRecord,
  SeverityLevel,
} from '../types';
import { HazardMap } from './HazardMap';

interface ReportHazardViewProps {
  draft: ReportDraft;
  onUpdateDraft: (patch: Partial<ReportDraft>) => void;
  onResetDraft: () => void;
  hospitals: HospitalRecord[];
  complaints: ComplaintRecord[];
  onComplaintCreated: (complaint: ComplaintRecord) => void;
  onNavigate: (page: AppPage) => void;
  onTrackComplaint: (complaintId: string) => void;
}

const CATEGORIES: HazardCategory[] = [
  'Pothole',
  'Road Crack',
  'Damaged Road Surface',
  'Waterlogging',
  'Other Hazard',
];

const SEVERITIES: SeverityLevel[] = ['Low', 'Medium', 'High', 'Critical'];

export function ReportHazardView({
  draft,
  onUpdateDraft,
  onResetDraft,
  hospitals,
  complaints,
  onComplaintCreated,
  onNavigate,
  onTrackComplaint,
}: ReportHazardViewProps) {
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] =
    useState<DuplicateWarning | null>(null);
  const [reviewStep, setReviewStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdComplaint, setCreatedComplaint] =
    useState<ComplaintRecord | null>(null);

  // Check duplicate reports whenever coordinates & category are set
  useEffect(() => {
    if (draft.lat === null || draft.lng === null) {
      setDuplicateWarning(null);
      return;
    }
    const controller = new AbortController();
    fetch(
      `/api/complaints/check-duplicate?lat=${draft.lat}&lng=${draft.lng}&category=${encodeURIComponent(
        draft.category
      )}`,
      { signal: controller.signal }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: DuplicateWarning | null) => {
        if (data) setDuplicateWarning(data);
      })
      .catch(() => {
        // ignore abort/network
      });
    return () => controller.abort();
  }, [draft.lat, draft.lng, draft.category]);

  const requestGpsLocation = () => {
    setGpsStatus(null);
    if (!navigator.geolocation) {
      setGpsStatus(
        'Geolocation is not supported by this browser. Enter location manually or click on the map.'
      );
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy);
        onUpdateDraft({
          lat,
          lng,
          locationSource: 'gps',
          accuracyMeters: acc,
          address:
            draft.address || `GPS Location (${lat}, ${lng})`,
        });
        setGpsStatus(`GPS captured accurately within ±${acc} m.`);
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus(
            'GPS permission denied. Please select a landmark preset, type an address, or click on the map below.'
          );
        } else {
          setGpsStatus(
            'Unable to lock GPS signal right now. Please enter location manually or click on the map.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 }
    );
  };

  const applyPresetLocation = (
    preset: (typeof RAICHUR_PRESET_LOCATIONS)[number]
  ) => {
    onUpdateDraft({
      lat: preset.lat,
      lng: preset.lng,
      address: preset.address,
      locationSource: 'manual',
    });
    setGpsStatus(`Selected reference landmark: ${preset.label}`);
  };

  const handleMapClick = (lat: number, lng: number) => {
    onUpdateDraft({
      lat,
      lng,
      locationSource: 'manual',
      address:
        draft.address || `Pinned road point (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    });
    setGpsStatus(`Pinned coordinates on map: ${lat}, ${lng}`);
  };

  const validateBeforeReview = (): boolean => {
    setSubmitError(null);
    if (!draft.description.trim() || draft.description.trim().length < 5) {
      setSubmitError('Please describe the road hazard (at least 5 characters).');
      return false;
    }
    if (!draft.address.trim() || draft.address.trim().length < 3) {
      setSubmitError('Please provide the road name or nearby landmark.');
      return false;
    }
    if (draft.lat === null || draft.lng === null) {
      setSubmitError(
        'Please capture GPS coordinates, pick a landmark preset, or click on the map to place a pin.'
      );
      return false;
    }
    return true;
  };

  const handleFinalSubmit = async () => {
    if (!validateBeforeReview()) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/complaints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reporterName: draft.reporterName.trim() || 'Citizen Reporter',
          reporterRole: draft.reporterRole,
          language: draft.language,
          description: draft.description.trim(),
          voiceTranscript: draft.voiceTranscript.trim() || undefined,
          category: draft.category,
          severity: draft.severity,
          imageUrl: draft.imageUrl || undefined,
          visionAnalysis: draft.visionAnalysis || null,
          location: {
            lat: draft.lat,
            lng: draft.lng,
            address: draft.address.trim(),
            source: draft.locationSource,
            accuracyMeters: draft.accuracyMeters,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to register complaint.');
      }
      const saved = data.complaint as ComplaintRecord;
      setCreatedComplaint(saved);
      onComplaintCreated(saved);
      onResetDraft();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to register complaint.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (createdComplaint) {
    return (
      <section className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-2xl font-bold text-[#0F2942]">
          Complaint Registered Successfully
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Save your unique Complaint ID to track municipal review and repair status.
        </p>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <span className="text-xs font-semibold text-slate-500">
              Complaint ID
            </span>
            <span className="font-mono text-lg font-bold text-[#0F2942] tabular-nums">
              {createdComplaint.id}
            </span>
          </div>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Category &amp; Severity</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {createdComplaint.category} · {createdComplaint.severity}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Nearest Hospital</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {createdComplaint.nearestHospitalName} ({createdComplaint.distanceToHospitalKm} km)
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Ambulance Access Impact Note</dt>
              <dd className="mt-0.5 text-slate-700">
                {createdComplaint.ambulanceImpactNote}
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onTrackComplaint(createdComplaint.id)}
            className="min-h-[44px] rounded-lg bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173a5e]"
          >
            Track Complaint Status
          </button>
          <button
            type="button"
            onClick={() => onNavigate('healthcare')}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#0F2942] hover:bg-slate-50"
          >
            View on Healthcare Map
          </button>
          <button
            type="button"
            onClick={() => setCreatedComplaint(null)}
            className="min-h-[44px] rounded-lg px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            Submit Another Report
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Structured Form & Review */}
      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F2942]">
              Report a Road Hazard
            </h2>
            <p className="text-xs text-slate-500">
              Complete or review details captured via Voice AI and Vision AI
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-[#0F2942] hover:bg-slate-50"
            >
              <Mic className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
              <span>Voice</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('vision')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-[#0F2942] hover:bg-slate-50"
            >
              <Camera className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
              <span>Photo</span>
            </button>
          </div>
        </div>

        {duplicateWarning?.hasPotentialDuplicate && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                <p className="font-bold">Possible Duplicate Hazard Nearby</p>
                <p className="mt-1">
                  An open report already exists within{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {duplicateWarning.matchingComplaints[0].distanceMeters} m
                  </span>
                  :
                </p>
                <ul className="mt-1.5 space-y-1">
                  {duplicateWarning.matchingComplaints.map((m) => (
                    <li key={m.id} className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onTrackComplaint(m.id)}
                        className="font-mono font-semibold text-[#0F2942] underline"
                      >
                        {m.id}
                      </button>
                      <span>· {m.category}</span>
                      <span>· {m.status}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {!reviewStep ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Reporter Name (Optional)
                </label>
                <input
                  type="text"
                  value={draft.reporterName}
                  onChange={(e) => onUpdateDraft({ reporterName: e.target.value })}
                  placeholder="Citizen name"
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Reporter Role
                </label>
                <select
                  value={draft.reporterRole}
                  onChange={(e) =>
                    onUpdateDraft({
                      reporterRole: e.target.value as ReportDraft['reporterRole'],
                    })
                  }
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#0D9488] focus:outline-none"
                >
                  <option value="Citizen">Citizen</option>
                  <option value="Ambulance Coordinator">
                    Ambulance Coordinator
                  </option>
                  <option value="Hospital Staff">Hospital Staff</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Road Damage Category
                </label>
                <select
                  value={draft.category}
                  onChange={(e) =>
                    onUpdateDraft({ category: e.target.value as HazardCategory })
                  }
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#0D9488] focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Severity Estimate
                </label>
                <select
                  value={draft.severity}
                  onChange={(e) =>
                    onUpdateDraft({ severity: e.target.value as SeverityLevel })
                  }
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#0D9488] focus:outline-none"
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Hazard Description
              </label>
              <textarea
                rows={3}
                value={draft.description}
                onChange={(e) => onUpdateDraft({ description: e.target.value })}
                placeholder="Describe pothole size, lane blockage, or waterlogging depth..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#0D9488] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Address / Landmark
              </label>
              <input
                type="text"
                value={draft.address}
                onChange={(e) => onUpdateDraft({ address: e.target.value })}
                placeholder="e.g. Near Navodaya Institute of Technology, Raichur"
                className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0D9488] focus:outline-none"
              />
            </div>

            {draft.imageUrl && (
              <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <img
                  src={draft.imageUrl}
                  alt="Attached road hazard photo"
                  referrerPolicy="no-referrer"
                  className="h-14 w-20 rounded-md object-cover shrink-0"
                />
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-semibold text-[#0F2942]">Road Photo Attached</p>
                  <p className="truncate text-slate-600">
                    {draft.visionAnalysis
                      ? `AI Vision: ${draft.visionAnalysis.detectedHazardType} (${draft.visionAnalysis.estimatedSeverity})`
                      : 'Photo ready for submission'}
                  </p>
                </div>
              </div>
            )}

            {submitError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {submitError}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                if (validateBeforeReview()) setReviewStep(true);
              }}
              className="min-h-[44px] w-full rounded-lg bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173a5e]"
            >
              Review Report Before Submitting
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
              <h3 className="text-sm font-bold text-[#0F2942]">
                Confirm Complaint Summary
              </h3>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Reporter</dt>
                  <dd className="font-medium text-slate-900">
                    {draft.reporterName || 'Citizen Reporter'} ({draft.reporterRole})
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Category / Severity</dt>
                  <dd className="font-semibold text-slate-900">
                    {draft.category} · {draft.severity}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Coordinates</dt>
                  <dd className="font-mono text-slate-900 tabular-nums">
                    {draft.lat}, {draft.lng} ({draft.locationSource.toUpperCase()})
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Location</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {draft.address}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Description</dt>
                  <dd className="mt-0.5 text-slate-800">{draft.description}</dd>
                </div>
              </dl>
            </div>

            {submitError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {submitError}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setReviewStep(false)}
                disabled={submitting}
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Edit Details
              </button>
              <button
                type="button"
                onClick={() => void handleFinalSubmit()}
                disabled={submitting}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b7a6f] disabled:opacity-60"
              >
                {submitting && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                <span>{submitting ? 'Registering...' : 'Confirm & Submit'}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Right: GPS Capture & Interactive Pin Placement */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0F2942]">
              GPS &amp; Map Location
            </h3>
            <p className="text-xs text-slate-500">
              Use device GPS or click directly on the map / presets if GPS is unavailable
            </p>
          </div>
          <button
            type="button"
            onClick={requestGpsLocation}
            disabled={gpsLoading}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173a5e] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {gpsLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Crosshair className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
            )}
            <span>{gpsLoading ? 'Locating...' : 'Use My GPS Location'}</span>
          </button>
        </div>

        {gpsStatus && (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            {gpsStatus}
          </p>
        )}

        {/* Manual Coordinates & Presets */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Latitude
            </label>
            <input
              type="number"
              step="0.000001"
              value={draft.lat ?? ''}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                onUpdateDraft({
                  lat: Number.isFinite(v) ? v : null,
                  locationSource: 'manual',
                });
              }}
              placeholder="16.1838"
              className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 font-mono text-xs tabular-nums focus:border-[#0D9488] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Longitude
            </label>
            <input
              type="number"
              step="0.000001"
              value={draft.lng ?? ''}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                onUpdateDraft({
                  lng: Number.isFinite(v) ? v : null,
                  locationSource: 'manual',
                });
              }}
              placeholder="77.3652"
              className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 font-mono text-xs tabular-nums focus:border-[#0D9488] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-medium text-slate-600">
            Quick Landmark Presets (Raichur Demonstration Corridor)
          </p>
          <div className="flex flex-wrap gap-2">
            {RAICHUR_PRESET_LOCATIONS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPresetLocation(preset)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#0D9488] hover:text-[#0F2942]"
              >
                <MapPin className="h-3 w-3 text-[#0D9488]" aria-hidden="true" />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        <HazardMap
          hospitals={hospitals}
          complaints={complaints}
          pickerCoordinates={
            draft.lat !== null && draft.lng !== null
              ? { lat: draft.lat, lng: draft.lng }
              : null
          }
          onSelectCoordinates={handleMapClick}
          heightClass="h-[320px]"
        />
      </section>
    </div>
  );
}
