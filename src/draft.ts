import type {
  HazardCategory,
  SeverityLevel,
  SupportedLanguage,
  VisionAnalysisResult,
} from './types';

export interface ReportDraft {
  reporterName: string;
  reporterRole: 'Citizen' | 'Ambulance Coordinator' | 'Hospital Staff';
  language: SupportedLanguage;
  description: string;
  voiceTranscript: string;
  category: HazardCategory;
  severity: SeverityLevel;
  imageUrl: string;
  visionAnalysis: VisionAnalysisResult | null;
  lat: number | null;
  lng: number | null;
  address: string;
  locationSource: 'gps' | 'manual';
  accuracyMeters?: number;
}

export const INITIAL_REPORT_DRAFT: ReportDraft = {
  reporterName: '',
  reporterRole: 'Citizen',
  language: 'en',
  description: '',
  voiceTranscript: '',
  category: 'Pothole',
  severity: 'High',
  imageUrl: '',
  visionAnalysis: null,
  lat: null,
  lng: null,
  address: '',
  locationSource: 'manual',
};

export const SAMPLE_ROAD_IMAGES = [
  {
    id: 'sample-pothole',
    label: 'Large Pothole Near College Road',
    url: '/src/assets/images/sample_pothole_road_1795795255363.jpg',
    context: 'Large asphalt pothole near Navodaya Institute of Technology, Raichur',
  },
  {
    id: 'sample-waterlogging',
    label: 'Hospital Approach Waterlogging',
    url: '/src/assets/images/sample_waterlogging_road_1795795255821.jpg',
    context: 'Standing monsoon floodwater outside hospital gate on Station Road',
  },
  {
    id: 'sample-cracks',
    label: 'Cracked Asphalt & Broken Shoulder',
    url: '/src/assets/images/sample_road_cracks_1795795255883.jpg',
    context: 'Severe pavement cracking on Lingasugur Road ambulance corridor',
  },
];

export const RAICHUR_PRESET_LOCATIONS = [
  {
    label: 'Navodaya Institute of Technology, Mantralayam Rd',
    lat: 16.1838,
    lng: 77.3652,
    address: 'Near Navodaya Institute of Technology, Mantralayam Road, Raichur',
  },
  {
    label: 'RIMS Teaching Hospital Gate, Hyderabad Rd',
    lat: 16.2165,
    lng: 77.3614,
    address: 'Hyderabad Road near RIMS Teaching Hospital, Raichur',
  },
  {
    label: 'District Government Hospital, Station Rd',
    lat: 16.2054,
    lng: 77.3472,
    address: 'Station Road near District Government Hospital, Raichur',
  },
  {
    label: 'Ambedkar Circle, Lingasugur Rd',
    lat: 16.1984,
    lng: 77.3414,
    address: 'Lingasugur Road near Ambedkar Circle, Raichur',
  },
];
