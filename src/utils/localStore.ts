import type {
  AdminUpdateRecord,
  ComplaintRecord,
  ComplaintStatus,
  DashboardSummary,
  HazardCategory,
} from '../types';

const STORAGE_KEY = 'ai_roadcare_mvp_v1';

interface LocalMvpStore {
  complaints: ComplaintRecord[];
  updatesById: Record<string, AdminUpdateRecord[]>;
  updatedAt: string;
}

function normalizeStatus(status: string): ComplaintStatus {
  if (status === 'Assigned') return 'Assigned to Municipal Team';
  if (
    status === 'Submitted' ||
    status === 'Under Review' ||
    status === 'Assigned to Municipal Team' ||
    status === 'Resolved'
  ) {
    return status;
  }
  return 'Submitted';
}

export function loadLocalStore(): LocalMvpStore {
  if (typeof window === 'undefined') {
    return { complaints: [], updatesById: {}, updatedAt: '' };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { complaints: [], updatesById: {}, updatedAt: '' };
    const parsed = JSON.parse(raw) as LocalMvpStore;
    if (!Array.isArray(parsed.complaints)) {
      return { complaints: [], updatesById: {}, updatedAt: '' };
    }
    return {
      complaints: parsed.complaints.map((c) => ({
        ...c,
        status: normalizeStatus(c.status),
      })),
      updatesById: parsed.updatesById || {},
      updatedAt: parsed.updatedAt || '',
    };
  } catch {
    return { complaints: [], updatesById: {}, updatedAt: '' };
  }
}

export function saveLocalComplaints(complaints: ComplaintRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadLocalStore();
    const payload: LocalMvpStore = {
      complaints,
      updatesById: existing.updatesById,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
}

export function saveLocalComplaintUpdates(
  complaintId: string,
  updates: AdminUpdateRecord[]
): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadLocalStore();
    const payload: LocalMvpStore = {
      complaints: existing.complaints,
      updatesById: {
        ...existing.updatesById,
        [complaintId.toUpperCase()]: updates,
      },
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function appendLocalComplaintUpdate(
  complaintId: string,
  update: AdminUpdateRecord
): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadLocalStore();
    const key = complaintId.toUpperCase();
    const prev = existing.updatesById[key] || [];
    const merged = [update, ...prev.filter((u) => u.id !== update.id)];
    saveLocalComplaintUpdates(complaintId, merged);
  } catch {
    // ignore
  }
}

export function mergeServerAndLocalComplaints(
  serverComplaints: ComplaintRecord[],
  localComplaints: ComplaintRecord[]
): {
  merged: ComplaintRecord[];
  localOnly: ComplaintRecord[];
} {
  const byId = new Map<string, ComplaintRecord>();
  for (const c of serverComplaints) {
    byId.set(c.id.toUpperCase(), c);
  }
  const localOnly: ComplaintRecord[] = [];
  for (const lc of localComplaints) {
    const key = lc.id.toUpperCase();
    const existing = byId.get(key);
    if (!existing) {
      byId.set(key, lc);
      localOnly.push(lc);
    } else if (
      new Date(lc.updatedAt).getTime() > new Date(existing.updatedAt).getTime()
    ) {
      byId.set(key, lc);
    }
  }
  const merged = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  return { merged, localOnly };
}

export function computeSummaryFromComplaints(
  complaints: ComplaintRecord[]
): DashboardSummary {
  const categories: HazardCategory[] = [
    'Pothole',
    'Road Crack',
    'Damaged Road Surface',
    'Waterlogging',
    'Other Hazard',
  ];
  const statuses: ComplaintStatus[] = [
    'Submitted',
    'Under Review',
    'Assigned to Municipal Team',
    'Resolved',
  ];

  const totalComplaints = complaints.length;
  const resolvedComplaints = complaints.filter(
    (c) => c.status === 'Resolved'
  ).length;
  const pendingComplaints = totalComplaints - resolvedComplaints;
  const highPriorityHazards = complaints.filter(
    (c) =>
      c.status !== 'Resolved' &&
      (c.severity === 'High' || c.severity === 'Critical')
  ).length;
  const nearHospitalHighRisk = complaints.filter(
    (c) => c.status !== 'Resolved' && c.ambulanceAccessRisk === 'High'
  ).length;

  const active = complaints.filter((c) => c.status !== 'Resolved');

  return {
    totalComplaints,
    pendingComplaints,
    highPriorityHazards,
    resolvedComplaints,
    nearHospitalHighRisk,
    estimatedRiskBreakdown: {
      high: active.filter((c) => c.ambulanceAccessRisk === 'High').length,
      moderate: active.filter((c) => c.ambulanceAccessRisk === 'Moderate').length,
      low: active.filter((c) => c.ambulanceAccessRisk === 'Low').length,
    },
    hazardDistribution: categories.map((category) => ({
      category,
      count: complaints.filter((c) => c.category === category).length,
    })),
    statusDistribution: statuses.map((status) => ({
      status,
      count: complaints.filter((c) => c.status === status).length,
    })),
  };
}
