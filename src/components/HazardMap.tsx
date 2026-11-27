import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { ComplaintRecord, HospitalRecord, SeverityLevel } from '../types';

interface HazardMapProps {
  hospitals: HospitalRecord[];
  complaints: ComplaintRecord[];
  selectedComplaintId?: string | null;
  pickerCoordinates?: { lat: number; lng: number } | null;
  userGpsLocation?: { lat: number; lng: number; accuracyMeters?: number } | null;
  centerCoordinates?: { lat: number; lng: number } | null;
  onSelectCoordinates?: (lat: number, lng: number) => void;
  onSelectComplaint?: (complaint: ComplaintRecord) => void;
  onTrackComplaint?: (complaintId: string) => void;
  heightClass?: string;
  showHospitalRadii?: boolean;
}

const SEVERITY_COLORS: Record<SeverityLevel, string> = {
  Critical: '#DC2626',
  High: '#EA580C',
  Medium: '#D97706',
  Low: '#0D9488',
};

export function HazardMap({
  hospitals,
  complaints,
  selectedComplaintId,
  pickerCoordinates,
  userGpsLocation,
  centerCoordinates,
  onSelectCoordinates,
  onSelectComplaint,
  onTrackComplaint,
  heightClass = 'h-[400px]',
  showHospitalRadii = true,
}: HazardMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectCoordsRef = useRef(onSelectCoordinates);
  const onSelectComplaintRef = useRef(onSelectComplaint);
  const onTrackComplaintRef = useRef(onTrackComplaint);
  onSelectCoordsRef.current = onSelectCoordinates;
  onSelectComplaintRef.current = onSelectComplaint;
  onTrackComplaintRef.current = onTrackComplaint;

  const [tileNotice, setTileNotice] = useState(false);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = pickerCoordinates
      ? [pickerCoordinates.lat, pickerCoordinates.lng]
      : centerCoordinates
      ? [centerCoordinates.lat, centerCoordinates.lng]
      : [16.202, 77.355];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 13,
      zoomControl: true,
    });

    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    });

    let errorCount = 0;
    tiles.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 3) {
        setTileNotice(true);
      }
    });

    tiles.addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onSelectCoordsRef.current) {
        onSelectCoordsRef.current(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-center when centerCoordinates or userGpsLocation explicitly changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (centerCoordinates) {
      map.setView([centerCoordinates.lat, centerCoordinates.lng], Math.max(map.getZoom(), 13), {
        animate: true,
      });
    }
  }, [centerCoordinates?.lat, centerCoordinates?.lng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userGpsLocation) return;
    map.setView([userGpsLocation.lat, userGpsLocation.lng], 14, { animate: true });
  }, [userGpsLocation?.lat, userGpsLocation?.lng]);

  // Sync markers whenever hospitals, complaints, GPS, or selection change
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Render verified hospitals + 1.5km access corridor circles
    for (const h of hospitals) {
      if (showHospitalRadii) {
        L.circle([h.lat, h.lng], {
          radius: 1500,
          color: '#0D9488',
          weight: 1,
          dashArray: '5 5',
          fillColor: '#0D9488',
          fillOpacity: 0.05,
        }).addTo(group);
      }

      const hospitalIcon = L.divIcon({
        className: 'roadcare-hospital-pin',
        html: `<div style="width:28px;height:28px;border-radius:8px;background:#0F2942;color:#FFFFFF;border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(15,41,66,0.35);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;font-family:'Plus Jakarta Sans',sans-serif;">H</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([h.lat, h.lng], { icon: hospitalIcon }).addTo(group);
      const sourceLabel =
        h.source === 'osm' ? 'OpenStreetMap Verified' : 'Reference Demo Hospital';
      marker.bindPopup(
        `<div style="min-width:210px;font-family:'DM Sans',sans-serif;">
          <div style="font-size:10px;font-weight:700;color:#0D9488;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px;">${escapeHtml(sourceLabel)}</div>
          <div style="font-weight:700;color:#0F2942;font-size:13px;margin-bottom:4px;">${escapeHtml(h.name)}</div>
          <div style="font-size:12px;color:#475569;margin-bottom:4px;">${escapeHtml(h.address)}</div>
          ${h.emergencyBeds > 0 ? `<div style="font-size:11px;color:#0F2942;">Emergency beds: ${h.emergencyBeds} · ${escapeHtml(h.ambulanceBayAccess)}</div>` : ''}
        </div>`
      );
    }

    // Render user GPS location marker ONLY when permission was granted
    if (userGpsLocation) {
      const gpsIcon = L.divIcon({
        className: 'roadcare-gps-pin',
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 0 0 4px rgba(37,99,235,0.28);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      L.marker([userGpsLocation.lat, userGpsLocation.lng], { icon: gpsIcon })
        .addTo(group)
        .bindPopup(
          `<div style="font-family:'DM Sans',sans-serif;font-size:12px;">
            <strong style="color:#1D4ED8;">Your GPS Location</strong><br/>
            <span style="font-family:'JetBrains Mono',monospace;font-size:11px;">${userGpsLocation.lat}, ${userGpsLocation.lng}</span>
            ${userGpsLocation.accuracyMeters ? `<br/><span style="color:#64748B;">Accuracy: ±${userGpsLocation.accuracyMeters} m</span>` : ''}
          </div>`
        );
    }

    // Render road hazard pins
    for (const c of complaints) {
      const color = SEVERITY_COLORS[c.severity] || '#D97706';
      const isSelected = c.id === selectedComplaintId;
      const isResolved = c.status === 'Resolved';
      const pinColor = isResolved ? '#16A34A' : color;
      const size = isSelected ? 22 : 17;

      const hazardIcon = L.divIcon({
        className: 'roadcare-hazard-pin',
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${pinColor};border:${isSelected ? '3px solid #0F2942' : '2px solid #FFFFFF'};box-shadow:0 2px 6px rgba(0,0,0,0.32);"></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([c.location.lat, c.location.lng], {
        icon: hazardIcon,
      }).addTo(group);

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '225px';
      popupEl.style.fontFamily = "'DM Sans', sans-serif";
      popupEl.innerHTML = `
        <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#0F2942;font-weight:700;margin-bottom:4px;">
          ${escapeHtml(c.id)}
        </div>
        <div style="font-size:13px;font-weight:700;color:#0F172A;margin-bottom:4px;">
          ${escapeHtml(c.category)}
        </div>
        <div style="font-size:12px;color:#334155;margin-bottom:2px;">
          <strong>Severity:</strong> ${escapeHtml(c.severity)}
        </div>
        <div style="font-size:12px;color:#334155;margin-bottom:6px;">
          <strong>Status:</strong> ${escapeHtml(c.status)}
        </div>
        <div style="font-size:11px;color:#475569;margin-bottom:6px;">
          ${escapeHtml(c.location.address)}
        </div>
        <div style="font-size:11px;color:#0F2942;border-top:1px solid #E2E8F0;padding-top:5px;">
          Nearest hospital: ${escapeHtml(c.nearestHospitalName)} (${c.distanceToHospitalKm} km)<br/>
          Estimated Corridor Risk: <strong>${escapeHtml(c.ambulanceAccessRisk)}</strong>
        </div>
      `;

      if (onTrackComplaintRef.current) {
        const trackBtn = document.createElement('button');
        trackBtn.type = 'button';
        trackBtn.textContent = 'Track Complaint Details';
        trackBtn.style.marginTop = '8px';
        trackBtn.style.width = '100%';
        trackBtn.style.padding = '6px 10px';
        trackBtn.style.borderRadius = '6px';
        trackBtn.style.background = '#0F2942';
        trackBtn.style.color = '#FFFFFF';
        trackBtn.style.fontSize = '11px';
        trackBtn.style.fontWeight = '600';
        trackBtn.style.border = 'none';
        trackBtn.style.cursor = 'pointer';
        trackBtn.addEventListener('click', () => {
          onTrackComplaintRef.current?.(c.id);
        });
        popupEl.appendChild(trackBtn);
      }

      marker.bindPopup(popupEl);

      marker.on('click', () => {
        if (onSelectComplaintRef.current) {
          onSelectComplaintRef.current(c);
        }
      });

      if (isSelected) {
        map.panTo([c.location.lat, c.location.lng], { animate: true });
      }
    }

    // Render interactive picker pin when reporting
    if (pickerCoordinates) {
      const pickerIcon = L.divIcon({
        className: 'roadcare-picker-pin',
        html: `<div style="width:24px;height:24px;border-radius:9999px;background:#0D9488;border:3px solid #FFFFFF;box-shadow:0 0 0 3px rgba(13,148,136,0.35);"></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      L.marker([pickerCoordinates.lat, pickerCoordinates.lng], {
        icon: pickerIcon,
      })
        .addTo(group)
        .bindPopup(
          `<div style="font-size:12px;font-weight:600;color:#0F2942;">Selected Hazard Pin<br/><span style="font-family:'JetBrains Mono',monospace;font-size:11px;">${pickerCoordinates.lat}, ${pickerCoordinates.lng}</span></div>`
        );

      map.setView([pickerCoordinates.lat, pickerCoordinates.lng], Math.max(map.getZoom(), 14));
    }
  }, [hospitals, complaints, selectedComplaintId, pickerCoordinates, userGpsLocation, showHospitalRadii]);

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      {tileNotice && (
        <div className="pointer-events-none absolute top-3 left-3 z-[400] rounded-lg border border-amber-200 bg-amber-50/95 px-3 py-1.5 text-xs text-amber-900 shadow-sm">
          OpenStreetMap street tiles could not load in this network; vector pins and coordinates remain active.
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#0F2942] text-[10px] font-bold text-white">
              H
            </span>
            Hospital (1.5 km ring)
          </span>
          {userGpsLocation && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
              Your GPS
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" />
            Critical
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" />
            High
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
            Medium
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
            Resolved
          </span>
        </div>
        {onSelectCoordinates && (
          <span className="font-medium text-[#0D9488]">
            Click anywhere on map to place pin
          </span>
        )}
      </div>
    </div>
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
