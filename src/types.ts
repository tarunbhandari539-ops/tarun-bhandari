export type SupportedLanguage = 'en' | 'kn' | 'hi';

export type HazardCategory =
  | 'Pothole'
  | 'Road Crack'
  | 'Damaged Road Surface'
  | 'Waterlogging'
  | 'Other Hazard';

export type SeverityLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type ComplaintStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Assigned to Municipal Team'
  | 'Resolved';

export type AmbulanceRiskLevel = 'High' | 'Moderate' | 'Low';

export interface GeoLocation {
  lat: number;
  lng: number;
  address: string;
  source: 'gps' | 'manual';
  accuracyMeters?: number;
}

export interface VisionAnalysisResult {
  detectedHazardType: HazardCategory;
  estimatedSeverity: SeverityLevel;
  aiExplanation: string;
  confidenceIndicator: 'High' | 'Moderate' | 'Low';
  uncertaintyNote: string;
  recommendedVerificationAction: string;
  disclaimer: string;
  analyzedAt: string;
}

export interface VoiceExtractionResult {
  hazardType: HazardCategory | 'Unknown';
  severity: SeverityLevel | 'Unknown';
  locationText: string;
  missingFields: string[];
  followUpQuestion: string;
  assistantReply: string;
  isComplete: boolean;
  summary: string;
  suggestedCoordinates?: {
    lat: number;
    lng: number;
    matchedLandmark: string;
  } | null;
}

export interface HospitalRecord {
  id: string;
  name: string;
  type: 'Government Medical College' | 'District Hospital' | 'Private Trauma Center' | 'Primary Health Centre';
  city: string;
  address: string;
  lat: number;
  lng: number;
  emergencyBeds: number;
  ambulanceBayAccess: string;
  isDemo: boolean;
  source?: 'osm' | 'reference-demo';
}

export interface AdminUpdateRecord {
  id: string;
  complaintId: string;
  previousStatus: ComplaintStatus;
  newStatus: ComplaintStatus;
  note: string;
  updatedBy: string;
  updatedAt: string;
}

export interface RoadHazardNode {
  id: string;
  complaintId: string;
  category: HazardCategory;
  severity: SeverityLevel;
  lat: number;
  lng: number;
  address: string;
  nearestHospitalId: string;
  nearestHospitalName: string;
  distanceToHospitalKm: number;
  ambulanceAccessRisk: AmbulanceRiskLevel;
  status: ComplaintStatus;
  updatedAt: string;
}

export interface ComplaintRecord {
  id: string;
  reporterName: string;
  reporterRole: 'Citizen' | 'Ambulance Coordinator' | 'Hospital Staff';
  language: SupportedLanguage;
  description: string;
  voiceTranscript?: string;
  category: HazardCategory;
  severity: SeverityLevel;
  imageUrl?: string;
  location: GeoLocation;
  visionAnalysis?: VisionAnalysisResult | null;
  nearestHospitalId: string;
  nearestHospitalName: string;
  distanceToHospitalKm: number;
  ambulanceAccessRisk: AmbulanceRiskLevel;
  ambulanceImpactNote: string;
  status: ComplaintStatus;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  role: 'citizen' | 'coordinator' | 'admin';
  preferredLanguage: SupportedLanguage;
  createdAt: string;
}

export interface DuplicateWarning {
  hasPotentialDuplicate: boolean;
  matchingComplaints: Array<{
    id: string;
    category: HazardCategory;
    address: string;
    distanceMeters: number;
    status: ComplaintStatus;
    createdAt: string;
  }>;
}

export interface DashboardSummary {
  totalComplaints: number;
  pendingComplaints: number;
  highPriorityHazards: number;
  resolvedComplaints: number;
  nearHospitalHighRisk: number;
  estimatedRiskBreakdown: {
    high: number;
    moderate: number;
    low: number;
  };
  hazardDistribution: Array<{ category: HazardCategory; count: number }>;
  statusDistribution: Array<{ status: ComplaintStatus; count: number }>;
}

export type AppPage =
  | 'home'
  | 'voice'
  | 'report'
  | 'vision'
  | 'healthcare'
  | 'track'
  | 'admin';
