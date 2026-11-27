import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Crosshair,
  Hospital,
  Info,
  Loader2,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import type { ComplaintRecord, DashboardSummary, HospitalRecord } from '../types';
import { HazardMap } from './HazardMap';
import {
  AmbulanceRiskText,
  SeverityIndicator,
  StatusIndicator,
} from './StatusText';

interface HealthcareMapViewProps {
  hospitals: HospitalRecord[];
  complaints: ComplaintRecord[];
  summary: DashboardSummary | null;
  loading: boolean;
  onTrackComplaint: (complaintId: string) => void;
}

export function HealthcareMapView({
  hospitals,
  complaints,
  summary,
  loading,
  onTrackComplaint,
}: HealthcareMapViewProps) {
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(
    null
  );
  const [onlyOpenRisks, setOnlyOpenRisks] = useState(true);

  // GPS & Manual Location Explorer
  const [userGps, setUserGps] = useState<{
    lat: number;
    lng: number;
    accuracyMeters?: number;
  } | null>(null);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [centerCoords, setCenterCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  // Dynamic OpenStreetMap Nearby Hospitals (only real OSM data or verified demo hospitals)
  const [nearbyHospitals, setNearbyHospitals] = useState<HospitalRecord[] | null>(
    null
  );
  const [hospitalLoading, setHospitalLoading] = useState(false);
  const [hospitalSourceNotice, setHospitalSourceNotice] = useState<string | null>(
    null
  );

  const displayedHospitals = nearbyHospitals ?? hospitals;

  const visibleComplaints = useMemo(() => {
    if (!onlyOpenRisks) return complaints;
    return complaints.filter((c) => c.status !== 'Resolved');
  }, [complaints, onlyOpenRisks]);

  const highSeverityActive = useMemo(
    () =>
      complaints.filter(
        (c) =>
          c.status !== 'Resolved' &&
          (c.severity === 'High' || c.severity === 'Critical')
      ),
    [complaints]
  );

  const nearHospitalHazards = useMemo(
    () =>
      visibleComplaints.filter(
        (c) =>
          c.distanceToHospitalKm <= 2.5 || c.ambulanceAccessRisk === 'High'
      ),
    [visibleComplaints]
  );

  const fetchVerifiedNearbyHospitals = async (lat: number, lng: number) => {
    setHospitalLoading(true);
    setHospitalSourceNotice(null);
    try {
      const res = await fetch(
        `/api/hospitals/nearby?lat=${lat}&lng=${lng}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to query nearby hospitals.');
      }
      if (Array.isArray(data.hospitals)) {
        setNearbyHospitals(data.hospitals);
      }
      if (data.message) {
        setHospitalSourceNotice(data.message);
      }
    } catch {
      setHospitalSourceNotice(
        'Live hospital lookup failed. Displaying existing verified records without inventing new locations.'
      );
    } finally {
      setHospitalLoading(false);
    }
  };

  const handleRequestGps = () => {
    setLocationNotice(null);
    if (!navigator.geolocation) {
      setLocationNotice(
        'Geolocation is not supported in this browser. Enter latitude and longitude manually below.'
      );
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy);
        setUserGps({ lat, lng, accuracyMeters: acc });
        setCenterCoords({ lat, lng });
        setManualLat(String(lat));
        setManualLng(String(lng));
        setLocationNotice(
          `GPS permission granted. Centered on (${lat}, ${lng}) within ±${acc} m.`
        );
        setGpsLoading(false);
        void fetchVerifiedNearbyHospitals(lat, lng);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationNotice(
            'GPS permission denied. You can enter coordinates manually below to inspect another area.'
          );
        } else {
          setLocationNotice(
            'Unable to obtain GPS fix. Use manual coordinates or click a hazard marker.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 }
    );
  };

  const handleManualLocationApply = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setLocationNotice('Enter valid latitude (-90 to 90) and longitude (-180 to 180).');
      return;
    }
    setCenterCoords({ lat, lng });
    setLocationNotice(`Map centered manually on (${lat.toFixed(4)}, ${lng.toFixed(4)}).`);
    void fetchVerifiedNearbyHospitals(lat, lng);
  };

  const resetToRaichurCorridor = () => {
    setNearbyHospitals(null);
    setHospitalSourceNotice(null);
    setUserGps(null);
    setCenterCoords({ lat: 16.202, lng: 77.355 });
    setLocationNotice('Showing reference Raichur hospital corridor.');
  };

  const hospitalStats = useMemo(() => {
    return displayedHospitals.map((h) => {
      const nearby = visibleComplaints.filter(
        (c) =>
          c.nearestHospitalId === h.id ||
          haversineKmClient(h.lat, h.lng, c.location.lat, c.location.lng) <= 2.5
      );
      const nearestDist = nearby.reduce<number | null>((best, cur) => {
        const d = haversineKmClient(h.lat, h.lng, cur.location.lat, cur.location.lng);
        return best === null || d < best ? d : best;
      }, null);
      const hasHigh = nearby.some(
        (c) => c.severity === 'Critical' || c.severity === 'High'
      );
      return {
        hospital: h,
        activeCount: nearby.length,
        nearestDistanceKm: nearestDist,
        corridorRisk: hasHigh
          ? 'High'
          : nearby.length > 0
          ? 'Moderate'
          : 'Low',
      };
    });
  }, [displayedHospitals, visibleComplaints]);

  const riskHigh = summary?.estimatedRiskBreakdown.high ?? 0;
  const riskMod = summary?.estimatedRiskBreakdown.moderate ?? 0;
  const riskLow = summary?.estimatedRiskBreakdown.low ?? 0;
  const riskTotal = Math.max(1, riskHigh + riskMod + riskLow);

  return (
    <div className="space-y-6">
      {/* Healthcare Accessibility Dashboard KPIs & Visual Risk Summary */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#0F2942]">
              Healthcare Accessibility Dashboard &amp; Risk Map
            </h2>
            <p className="max-w-3xl text-xs leading-relaxed text-slate-600">
              Monitors reported potholes and road damage relative to hospital approach corridors. Numbers and map pins update automatically as complaints are registered or resolved.
            </p>
          </div>

          <div className="flex items-center rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setOnlyOpenRisks(true)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                onlyOpenRisks
                  ? 'bg-white text-[#0F2942] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active Hazards ({complaints.filter((c) => c.status !== 'Resolved').length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyOpenRisks(false)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                !onlyOpenRisks
                  ? 'bg-white text-[#0F2942] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Reports ({complaints.length})
            </button>
          </div>
        </div>

        {/* 5 Core Metrics */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Registered</span>
              <Activity className="h-4 w-4 text-[#0F2942]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-[#0F2942] tabular-nums">
              {loading ? '—' : summary?.totalComplaints ?? complaints.length}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>High-Severity Active</span>
              <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-red-700 tabular-nums">
              {loading ? '—' : highSeverityActive.length}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Pending Complaints</span>
              <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {loading ? '—' : summary?.pendingComplaints ?? 0}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Resolved Complaints</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {loading ? '—' : summary?.resolvedComplaints ?? 0}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Near Hospitals (&le;2.5 km)</span>
              <Hospital className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-[#0D9488] tabular-nums">
              {loading ? '—' : nearHospitalHazards.length}
            </p>
          </div>
        </div>

        {/* Simple Visual Summary of Estimated Ambulance-Access Risks */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[#0F2942]">
              Estimated Ambulance-Access Risk Summary (Active Hazards)
            </h3>
            <span className="text-xs text-slate-500">
              Estimated prioritization only — does not guarantee route passability
            </span>
          </div>

          <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-slate-200">
            {riskHigh + riskMod + riskLow === 0 ? (
              <div className="h-full w-full bg-emerald-500/50" />
            ) : (
              <>
                <div
                  className="h-full bg-red-600 transition-all"
                  style={{ width: `${(riskHigh / riskTotal) * 100}%` }}
                  title={`Estimated High Risk: ${riskHigh}`}
                />
                <div
                  className="h-full bg-amber-500 transition-all"
                  style={{ width: `${(riskMod / riskTotal) * 100}%` }}
                  title={`Estimated Moderate Risk: ${riskMod}`}
                />
                <div
                  className="h-full bg-[#0D9488] transition-all"
                  style={{ width: `${(riskLow / riskTotal) * 100}%` }}
                  title={`Estimated Low Risk: ${riskLow}`}
                />
              </>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-6 text-xs text-slate-700">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
              Estimated High Risk: <strong className="font-mono tabular-nums">{riskHigh}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Estimated Moderate Risk: <strong className="font-mono tabular-nums">{riskMod}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0D9488]" />
              Estimated Low Risk: <strong className="font-mono tabular-nums">{riskLow}</strong>
            </span>
          </div>
        </div>

        {/* GPS & Manual Location Controls */}
        <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRequestGps}
              disabled={gpsLoading || hospitalLoading}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173a5e] disabled:opacity-60 whitespace-nowrap"
            >
              {gpsLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Crosshair className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
              )}
              <span>{gpsLoading ? 'Requesting GPS...' : 'Use My GPS & Find Nearby Hospitals'}</span>
            </button>

            {nearbyHospitals && (
              <button
                type="button"
                onClick={resetToRaichurCorridor}
                className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Show Reference Corridor
              </button>
            )}
          </div>

          <form
            onSubmit={handleManualLocationApply}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="number"
              step="0.0001"
              value={manualLat}
              onChange={(e) => setManualLat(e.target.value)}
              placeholder="Lat (e.g. 16.202)"
              aria-label="Manual latitude"
              className="min-h-[38px] w-32 rounded-lg border border-slate-300 px-2.5 font-mono text-xs tabular-nums focus:border-[#0D9488] focus:outline-none"
            />
            <input
              type="number"
              step="0.0001"
              value={manualLng}
              onChange={(e) => setManualLng(e.target.value)}
              placeholder="Lng (e.g. 77.355)"
              aria-label="Manual longitude"
              className="min-h-[38px] w-32 rounded-lg border border-slate-300 px-2.5 font-mono text-xs tabular-nums focus:border-[#0D9488] focus:outline-none"
            />
            <button
              type="submit"
              disabled={hospitalLoading}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0F2942] hover:bg-slate-50 whitespace-nowrap"
            >
              <MapPin className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
              <span>Center Map</span>
            </button>
          </form>
        </div>

        {(locationNotice || hospitalSourceNotice || hospitalLoading) && (
          <div className="space-y-1.5 text-xs">
            {locationNotice && (
              <p className="text-slate-700">{locationNotice}</p>
            )}
            {hospitalLoading && (
              <p className="inline-flex items-center gap-1.5 text-[#0D9488]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Querying verified OpenStreetMap hospital records...</span>
              </p>
            )}
            {hospitalSourceNotice && (
              <p className="text-slate-600">{hospitalSourceNotice}</p>
            )}
          </div>
        )}

        <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" aria-hidden="true" />
          <p>
            Safety Notice: Estimated corridor risks help municipal teams prioritize road repairs. AI RoadCare does not track ambulances in real time or claim that any route is guaranteed safe.
          </p>
        </div>
      </section>

      {/* Interactive Map + Near-Hospital Hazards Sidebar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <HazardMap
            hospitals={displayedHospitals}
            complaints={visibleComplaints}
            selectedComplaintId={selectedComplaintId}
            userGpsLocation={userGps}
            centerCoordinates={centerCoords}
            onSelectComplaint={(c) => setSelectedComplaintId(c.id)}
            onTrackComplaint={onTrackComplaint}
            heightClass="h-[460px]"
            showHospitalRadii
          />
        </div>

        <aside className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-4">
          <div className="border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0F2942]">
                Reported Hazards Near Hospitals ({nearHospitalHazards.length})
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Click a hazard to center map, or inspect full history
            </p>
          </div>

          <div className="divide-y divide-slate-200 overflow-y-auto max-h-[420px]">
            {loading ? (
              <div className="p-6 text-xs text-slate-500">
                Loading hazard locations...
              </div>
            ) : nearHospitalHazards.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">
                No active hazards flagged near available hospital coordinates.
              </div>
            ) : (
              nearHospitalHazards.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedComplaintId(c.id)}
                  className={`cursor-pointer space-y-2 p-4 transition-colors hover:bg-slate-50 ${
                    selectedComplaintId === c.id ? 'bg-teal-50/60' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                      {c.id}
                    </span>
                    <SeverityIndicator severity={c.severity} />
                  </div>
                  <p className="text-xs font-semibold text-slate-900">
                    {c.category} — {c.location.address}
                  </p>
                  <p className="text-xs text-slate-600">
                    {c.distanceToHospitalKm} km from {c.nearestHospitalName}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <StatusIndicator status={c.status} />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTrackComplaint(c.id);
                      }}
                      className="text-xs font-semibold text-[#0D9488] hover:underline"
                    >
                      Track Report
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      {/* Hospital Access Corridor Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-base font-bold text-[#0F2942]">
            Nearby Hospitals &amp; Estimated Corridor Risk ({displayedHospitals.length})
          </h3>
        </div>
        {displayedHospitals.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No verified hospital records available for the selected area. Click "Show Reference Corridor" to view the demonstration Raichur corridor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-6 py-3 font-semibold">Hospital Facility</th>
                  <th className="px-4 py-3 font-semibold">Data Source</th>
                  <th className="px-4 py-3 text-right font-semibold">Nearby Hazards</th>
                  <th className="px-4 py-3 text-right font-semibold">Nearest Hazard</th>
                  <th className="px-6 py-3 font-semibold">Estimated Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {hospitalStats.map((row) => (
                  <tr key={row.hospital.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-2 font-semibold text-[#0F2942]">
                        <Hospital className="h-4 w-4 shrink-0 text-[#0D9488]" aria-hidden="true" />
                        <span>{row.hospital.name}</span>
                      </div>
                      <p className="mt-0.5 text-slate-500">{row.hospital.address}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {row.hospital.source === 'osm'
                        ? 'OpenStreetMap'
                        : 'Reference Demo'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-800">
                      {row.activeCount}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-800">
                      {row.nearestDistanceKm !== null
                        ? `${row.nearestDistanceKm} km`
                        : 'None'}
                    </td>
                    <td className="px-6 py-3.5">
                      <AmbulanceRiskText
                        risk={row.corridorRisk as 'High' | 'Moderate' | 'Low'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function haversineKmClient(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}
