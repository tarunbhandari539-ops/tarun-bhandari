import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminUpdateRecord,
  AmbulanceRiskLevel,
  ComplaintRecord,
  ComplaintStatus,
  DashboardSummary,
  DuplicateWarning,
  GeoLocation,
  HazardCategory,
  HospitalRecord,
  RoadHazardNode,
  SeverityLevel,
  SupportedLanguage,
  UserProfile,
  VisionAnalysisResult,
} from '../src/types.ts';

export interface StoredDatabase {
  users: UserProfile[];
  complaints: ComplaintRecord[];
  roadHazards: RoadHazardNode[];
  hospitals: HospitalRecord[];
  adminUpdates: AdminUpdateRecord[];
  adminCredential: {
    passcodeHash: string;
    salt: string;
    claimedAt: string;
  } | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'roadcare-db.json');

export function haversineDistanceKm(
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
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

const SEED_HOSPITALS: HospitalRecord[] = [
  {
    id: 'HOSP-RAICHUR-01',
    name: 'Navodaya Medical College Hospital & Research Centre',
    type: 'Government Medical College',
    city: 'Raichur',
    address: 'Mantralayam Road, Navodaya Nagar, Raichur, Karnataka 584103',
    lat: 16.1859,
    lng: 77.3679,
    emergencyBeds: 42,
    ambulanceBayAccess: 'Mantralayam Road arterial approach',
    isDemo: true,
    source: 'reference-demo',
  },
  {
    id: 'HOSP-RAICHUR-02',
    name: 'RIMS — Raichur Institute of Medical Sciences Teaching Hospital',
    type: 'Government Medical College',
    city: 'Raichur',
    address: 'Hyderabad Road, Near Sath Kacheri, Raichur, Karnataka 584102',
    lat: 16.2165,
    lng: 77.3614,
    emergencyBeds: 64,
    ambulanceBayAccess: 'Hyderabad Road primary emergency gate',
    isDemo: true,
    source: 'reference-demo',
  },
  {
    id: 'HOSP-RAICHUR-03',
    name: 'District Government Hospital (OPEC)',
    type: 'District Hospital',
    city: 'Raichur',
    address: 'Station Road, Nijalingappa Colony, Raichur, Karnataka 584101',
    lat: 16.2054,
    lng: 77.3472,
    emergencyBeds: 38,
    ambulanceBayAccess: 'Station Road & Ring Road junction',
    isDemo: true,
    source: 'reference-demo',
  },
  {
    id: 'HOSP-RAICHUR-04',
    name: 'Balanku Trauma & Emergency Care Centre',
    type: 'Private Trauma Center',
    city: 'Raichur',
    address: 'Lingasugur Road, Near Ambedkar Circle, Raichur, Karnataka 584101',
    lat: 16.1992,
    lng: 77.3396,
    emergencyBeds: 18,
    ambulanceBayAccess: 'Lingasugur Road eastbound lane',
    isDemo: true,
    source: 'reference-demo',
  },
  {
    id: 'HOSP-RAICHUR-05',
    name: 'Yermarus Community Health & Maternity Centre',
    type: 'Primary Health Centre',
    city: 'Raichur',
    address: 'Yermarus Camp, Hyderabad Highway, Raichur, Karnataka 584135',
    lat: 16.2572,
    lng: 77.3728,
    emergencyBeds: 12,
    ambulanceBayAccess: 'NH-167 service road entrance',
    isDemo: true,
    source: 'reference-demo',
  },
];

function createSeedComplaints(hospitals: HospitalRecord[]): {
  complaints: ComplaintRecord[];
  roadHazards: RoadHazardNode[];
  adminUpdates: AdminUpdateRecord[];
} {
  const rawSeeds: Array<{
    id: string;
    reporterName: string;
    reporterRole: 'Citizen' | 'Ambulance Coordinator' | 'Hospital Staff';
    language: SupportedLanguage;
    description: string;
    voiceTranscript: string;
    category: HazardCategory;
    severity: SeverityLevel;
    imageUrl: string;
    location: GeoLocation;
    status: ComplaintStatus;
    hoursAgo: number;
    visionAnalysis: VisionAnalysisResult;
  }> = [
    {
      id: 'RC-2026-1042',
      reporterName: 'Basavaraj Patil',
      reporterRole: 'Citizen',
      language: 'en',
      description:
        'Deep, wide pothole filled with loose gravel near Navodaya Institute of Technology main approach road on Mantralayam Road.',
      voiceTranscript:
        'There is a large pothole near Navodaya Institute of Technology, Raichur.',
      category: 'Pothole',
      severity: 'Critical',
      imageUrl: '/src/assets/images/sample_pothole_road_1795795255363.jpg',
      location: {
        lat: 16.1838,
        lng: 77.3652,
        address: 'Near Navodaya Institute of Technology, Mantralayam Road, Raichur',
        source: 'gps',
        accuracyMeters: 14,
      },
      status: 'Under Review',
      hoursAgo: 3,
      visionAnalysis: {
        detectedHazardType: 'Pothole',
        estimatedSeverity: 'Critical',
        aiExplanation:
          'Visible wide asphalt cavity with exposed sub-base gravel and fractured pavement rim occupying a central vehicle lane.',
        confidenceIndicator: 'High',
        uncertaintyNote:
          'Single-angle daylight photograph cannot measure exact subsurface water undermining or true depth beneath loose gravel.',
        recommendedVerificationAction:
          'Dispatch municipal road inspection crew to measure cavity depth and place reflective warning cones along the Navodaya Hospital approach.',
        disclaimer:
          'AI assessment is an assistive estimate only and does not certify road safety or replace an on-site civil engineer inspection.',
        analyzedAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
      },
    },
    {
      id: 'RC-2026-1039',
      reporterName: 'Dr. Kavitha Deshmukh',
      reporterRole: 'Hospital Staff',
      language: 'kn',
      description:
        'Severe monsoon waterlogging outside emergency entrance corridor causing ambulances and two-wheelers to slow sharply.',
      voiceTranscript:
        'ರಾಯಚೂರು ಜಿಲ್ಲಾ ಆಸ್ಪತ್ರೆ ರಸ್ತೆಯಲ್ಲಿ ತೀವ್ರ ನೀರು ನಿಂತಿದ್ದು ಆಂಬ್ಯುಲೆನ್ಸ್ ಸಂಚಾರಕ್ಕೆ ತೊಂದರೆಯಾಗುತ್ತಿದೆ.',
      category: 'Waterlogging',
      severity: 'High',
      imageUrl: '/src/assets/images/sample_waterlogging_road_1795795255821.jpg',
      location: {
        lat: 16.2041,
        lng: 77.3489,
        address: 'Station Road near District Government Hospital Entrance, Raichur',
        source: 'gps',
        accuracyMeters: 18,
      },
      status: 'Assigned to Municipal Team',
      hoursAgo: 9,
      visionAnalysis: {
        detectedHazardType: 'Waterlogging',
        estimatedSeverity: 'High',
        aiExplanation:
          'Standing muddy water covers both carriageways outside a healthcare facility gate, obscuring lane markings and potential submerged potholes.',
        confidenceIndicator: 'High',
        uncertaintyNote:
          'Surface water obscures the underlying asphalt condition; actual roadbed erosion cannot be visually confirmed from the photo alone.',
        recommendedVerificationAction:
          'Clear roadside storm drains and inspect submerged pavement before heavy emergency vehicle transit.',
        disclaimer:
          'AI assessment is an assistive estimate only and does not certify road safety or replace an on-site civil engineer inspection.',
        analyzedAt: new Date(Date.now() - 9 * 3600_000).toISOString(),
      },
    },
    {
      id: 'RC-2026-1035',
      reporterName: 'Imran Qureshi',
      reporterRole: 'Ambulance Coordinator',
      language: 'hi',
      description:
        'Extensive alligator cracking and crumbling road shoulder along Lingasugur Road ambulance corridor.',
      voiceTranscript:
        'लिंगसुगुर रोड पर अंबेडकर सर्कल के पास सड़क की सतह बुरी तरह टूट गई है और गहरी दरारें हैं।',
      category: 'Road Crack',
      severity: 'High',
      imageUrl: '/src/assets/images/sample_road_cracks_1795795255883.jpg',
      location: {
        lat: 16.1984,
        lng: 77.3414,
        address: 'Lingasugur Road near Ambedkar Circle, Raichur',
        source: 'manual',
      },
      status: 'Submitted',
      hoursAgo: 18,
      visionAnalysis: {
        detectedHazardType: 'Road Crack',
        estimatedSeverity: 'High',
        aiExplanation:
          'Interconnected fatigue cracking and broken edge shoulder reducing usable carriageway width for emergency vehicles.',
        confidenceIndicator: 'Moderate',
        uncertaintyNote:
          'Surface cracking depth and structural base failure require physical deflection or core verification by municipal engineers.',
        recommendedVerificationAction:
          'Schedule urgent edge stabilization and cold-mix patching along the Lingasugur Road corridor.',
        disclaimer:
          'AI assessment is an assistive estimate only and does not certify road safety or replace an on-site civil engineer inspection.',
        analyzedAt: new Date(Date.now() - 18 * 3600_000).toISOString(),
      },
    },
    {
      id: 'RC-2026-1028',
      reporterName: 'Suresh Gowda',
      reporterRole: 'Citizen',
      language: 'en',
      description:
        'Uneven damaged tarmac patch near Hyderabad Road junction close to RIMS Medical College gate.',
      voiceTranscript:
        'Damaged road surface near RIMS Hospital gate on Hyderabad Road.',
      category: 'Damaged Road Surface',
      severity: 'Medium',
      imageUrl: '/src/assets/images/sample_road_cracks_1795795255883.jpg',
      location: {
        lat: 16.2151,
        lng: 77.3602,
        address: 'Hyderabad Road, near RIMS Teaching Hospital Gate, Raichur',
        source: 'gps',
        accuracyMeters: 22,
      },
      status: 'Resolved',
      hoursAgo: 52,
      visionAnalysis: {
        detectedHazardType: 'Damaged Road Surface',
        estimatedSeverity: 'Medium',
        aiExplanation:
          'Uneven patchwork and surface raveling along the outer lane near hospital approach.',
        confidenceIndicator: 'Moderate',
        uncertaintyNote:
          'Lighting glare reduces contrast on minor depressions; field check verified repair depth.',
        recommendedVerificationAction:
          'Verify completed hot-mix resurfacing during routine ward inspection.',
        disclaimer:
          'AI assessment is an assistive estimate only and does not certify road safety or replace an on-site civil engineer inspection.',
        analyzedAt: new Date(Date.now() - 52 * 3600_000).toISOString(),
      },
    },
  ];

  const complaints: ComplaintRecord[] = [];
  const roadHazards: RoadHazardNode[] = [];
  const adminUpdates: AdminUpdateRecord[] = [];

  for (const seed of rawSeeds) {
    const nearest = findNearestHospital(seed.location.lat, seed.location.lng, hospitals);
    const risk = computeAmbulanceRisk(seed.severity, nearest.distanceKm);
    const createdAt = new Date(Date.now() - seed.hoursAgo * 3600_000).toISOString();
    const updatedAt = new Date(
      Date.now() - Math.max(1, seed.hoursAgo - 1) * 3600_000
    ).toISOString();

    const complaint: ComplaintRecord = {
      id: seed.id,
      reporterName: seed.reporterName,
      reporterRole: seed.reporterRole,
      language: seed.language,
      description: seed.description,
      voiceTranscript: seed.voiceTranscript,
      category: seed.category,
      severity: seed.severity,
      imageUrl: seed.imageUrl,
      location: seed.location,
      visionAnalysis: seed.visionAnalysis,
      nearestHospitalId: nearest.hospital.id,
      nearestHospitalName: nearest.hospital.name,
      distanceToHospitalKm: nearest.distanceKm,
      ambulanceAccessRisk: risk.risk,
      ambulanceImpactNote: risk.note,
      status: seed.status,
      isDemo: true,
      createdAt,
      updatedAt,
    };

    complaints.push(complaint);

    roadHazards.push({
      id: `HAZ-${seed.id}`,
      complaintId: seed.id,
      category: seed.category,
      severity: seed.severity,
      lat: seed.location.lat,
      lng: seed.location.lng,
      address: seed.location.address,
      nearestHospitalId: nearest.hospital.id,
      nearestHospitalName: nearest.hospital.name,
      distanceToHospitalKm: nearest.distanceKm,
      ambulanceAccessRisk: risk.risk,
      status: seed.status,
      updatedAt,
    });

    adminUpdates.push({
      id: `UPD-${seed.id}-1`,
      complaintId: seed.id,
      previousStatus: 'Submitted',
      newStatus: seed.status,
      note:
        seed.status === 'Resolved'
          ? 'Demonstration Record: Municipal asphalt crew completed patch repair and cleared emergency lane.'
          : seed.status === 'Assigned to Municipal Team'
          ? 'Demonstration Record: Assigned to Raichur City Corporation Zone-2 rapid drainage team.'
          : seed.status === 'Under Review'
          ? 'Demonstration Record: Flagged for priority inspection due to proximity to Navodaya Medical College Hospital.'
          : 'Demonstration Record: Logged via citizen voice intake.',
      updatedBy: 'Raichur Municipal Control (Demo)',
      updatedAt,
    });
  }

  return { complaints, roadHazards, adminUpdates };
}

export function findNearestHospital(
  lat: number,
  lng: number,
  hospitals: HospitalRecord[]
): { hospital: HospitalRecord; distanceKm: number } {
  let closest = hospitals[0];
  let bestDist = haversineDistanceKm(lat, lng, closest.lat, closest.lng);
  for (const h of hospitals.slice(1)) {
    const d = haversineDistanceKm(lat, lng, h.lat, h.lng);
    if (d < bestDist) {
      bestDist = d;
      closest = h;
    }
  }
  return { hospital: closest, distanceKm: bestDist };
}

export function computeAmbulanceRisk(
  severity: SeverityLevel,
  distanceKm: number
): { risk: AmbulanceRiskLevel; note: string } {
  if (distanceKm <= 1.5 && (severity === 'Critical' || severity === 'High')) {
    return {
      risk: 'High',
      note: `Reported hazard is ${distanceKm} km from hospital access corridor; potential ambulance deceleration or single-lane bottleneck (requires on-site verification).`,
    };
  }
  if (distanceKm <= 3.5 || severity === 'High' || severity === 'Critical') {
    return {
      risk: 'Moderate',
      note: `Located ${distanceKm} km from nearest hospital; may slow emergency transit along feeder streets depending on traffic volume.`,
    };
  }
  return {
    risk: 'Low',
    note: `Located ${distanceKm} km from nearest hospital; lower direct hospital gate impact, subject to local road inspection.`,
  };
}

let memoryCache: StoredDatabase | null = null;

function createInitialDatabase(): StoredDatabase {
  const hospitals = SEED_HOSPITALS;
  const seeded = createSeedComplaints(hospitals);
  return {
    users: [
      {
        id: 'USR-DEMO-1',
        name: 'Citizen Reporter',
        role: 'citizen',
        preferredLanguage: 'en',
        createdAt: new Date().toISOString(),
      },
    ],
    complaints: seeded.complaints,
    roadHazards: seeded.roadHazards,
    hospitals,
    adminUpdates: seeded.adminUpdates,
    adminCredential: null,
  };
}

export function normalizeStatus(status: string): ComplaintStatus {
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

export function loadDatabase(): StoredDatabase {
  if (memoryCache) return memoryCache;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StoredDatabase;
      if (parsed && Array.isArray(parsed.complaints) && Array.isArray(parsed.hospitals)) {
        parsed.complaints = parsed.complaints.map((c) => ({
          ...c,
          status: normalizeStatus(c.status),
        }));
        parsed.roadHazards = (parsed.roadHazards || []).map((h) => ({
          ...h,
          status: normalizeStatus(h.status),
        }));
        parsed.adminUpdates = (parsed.adminUpdates || []).map((u) => ({
          ...u,
          previousStatus: normalizeStatus(u.previousStatus),
          newStatus: normalizeStatus(u.newStatus),
        }));
        memoryCache = parsed;
        return memoryCache;
      }
    }
  } catch (err) {
    console.warn('Failed to read local DB file, initializing fresh seed:', err);
  }
  memoryCache = createInitialDatabase();
  saveDatabase(memoryCache);
  return memoryCache;
}

export function saveDatabase(db: StoredDatabase): void {
  memoryCache = db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.warn('Unable to persist DB to disk (using in-memory state):', err);
  }
}

export function checkDuplicateComplaints(
  db: StoredDatabase,
  lat: number,
  lng: number,
  category: HazardCategory
): DuplicateWarning {
  const matches = db.complaints
    .filter((c) => c.status !== 'Resolved')
    .map((c) => {
      const distMeters = Math.round(
        haversineDistanceKm(lat, lng, c.location.lat, c.location.lng) * 1000
      );
      return {
        id: c.id,
        category: c.category,
        address: c.location.address,
        distanceMeters: distMeters,
        status: c.status,
        createdAt: c.createdAt,
      };
    })
    .filter(
      (m) =>
        m.distanceMeters <= 250 &&
        (m.category === category || m.distanceMeters <= 120)
    )
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 3);

  return {
    hasPotentialDuplicate: matches.length > 0,
    matchingComplaints: matches,
  };
}

export function computeDashboardSummary(db: StoredDatabase): DashboardSummary {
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

  const totalComplaints = db.complaints.length;
  const resolvedComplaints = db.complaints.filter(
    (c) => c.status === 'Resolved'
  ).length;
  const pendingComplaints = totalComplaints - resolvedComplaints;
  const highPriorityHazards = db.complaints.filter(
    (c) =>
      c.status !== 'Resolved' &&
      (c.severity === 'High' || c.severity === 'Critical')
  ).length;
  const nearHospitalHighRisk = db.complaints.filter(
    (c) => c.status !== 'Resolved' && c.ambulanceAccessRisk === 'High'
  ).length;

  const activeComplaints = db.complaints.filter((c) => c.status !== 'Resolved');
  const estimatedRiskBreakdown = {
    high: activeComplaints.filter((c) => c.ambulanceAccessRisk === 'High').length,
    moderate: activeComplaints.filter((c) => c.ambulanceAccessRisk === 'Moderate').length,
    low: activeComplaints.filter((c) => c.ambulanceAccessRisk === 'Low').length,
  };

  return {
    totalComplaints,
    pendingComplaints,
    highPriorityHazards,
    resolvedComplaints,
    nearHospitalHighRisk,
    estimatedRiskBreakdown,
    hazardDistribution: categories.map((category) => ({
      category,
      count: db.complaints.filter((c) => c.category === category).length,
    })),
    statusDistribution: statuses.map((status) => ({
      status,
      count: db.complaints.filter((c) => c.status === status).length,
    })),
  };
}

export function generateComplaintId(db: StoredDatabase): string {
  const year = new Date().getFullYear();
  let candidate = '';
  do {
    const num = Math.floor(1000 + Math.random() * 9000);
    candidate = `RC-${year}-${num}`;
  } while (db.complaints.some((c) => c.id === candidate));
  return candidate;
}
