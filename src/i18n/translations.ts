import type {
  ComplaintStatus,
  HazardCategory,
  SeverityLevel,
  SupportedLanguage,
} from '../types';

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
  speechLocale: string;
  sampleVoicePhrase: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    speechLocale: 'en-IN',
    sampleVoicePhrase:
      'There is a large pothole near Navodaya Institute of Technology, Raichur.',
  },
  {
    code: 'kn',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    speechLocale: 'kn-IN',
    sampleVoicePhrase:
      'ರಾಯಚೂರಿನ ನವೋದಯ ಇನ್‌ಸ್ಟಿಟ್ಯೂಟ್ ಆಫ್ ಟೆಕ್ನಾಲಜಿ ಹತ್ತಿರ ದೊಡ್ಡ ಗುಂಡಿ ಇದೆ.',
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    speechLocale: 'hi-IN',
    sampleVoicePhrase:
      'रायचूर के नवोदय इंस्टीट्यूट ऑफ टेक्नोलॉजी के पास एक बड़ा गड्ढा है।',
  },
];

interface UiStrings {
  brandName: string;
  navHome: string;
  navVoice: string;
  navReport: string;
  navVision: string;
  navHealthcare: string;
  navTrack: string;
  navAdmin: string;
  ctaReport: string;
  heroTitle: string;
  heroSubtitle: string;
  tapToSpeak: string;
  listeningNow: string;
  startReporting: string;
  uploadImage: string;
  recentComplaints: string;
  healthcareSummary: string;
  voicePromptHint: string;
  trySamplePhrase: string;
  submitReport: string;
  trackPlaceholder: string;
  trackButton: string;
  disclaimerBanner: string;
}

export const UI_STRINGS: Record<SupportedLanguage, UiStrings> = {
  en: {
    brandName: 'AI RoadCare',
    navHome: 'Home',
    navVoice: 'Voice Assistant',
    navReport: 'Report a Road Hazard',
    navVision: 'AI Image Detection',
    navHealthcare: 'Healthcare Access Map',
    navTrack: 'Track Complaint',
    navAdmin: 'Admin Dashboard',
    ctaReport: 'Start Reporting',
    heroTitle: 'Report road hazards by voice to safeguard ambulance access',
    heroSubtitle:
      'Speak in English, Kannada, or Hindi to report potholes, road cracks, and waterlogging. AI RoadCare structures your report and flags risks near hospitals for municipal teams.',
    tapToSpeak: 'Tap to Speak Road Hazard',
    listeningNow: 'Listening... Speak clearly (Tap to stop)',
    startReporting: 'Start Reporting',
    uploadImage: 'Upload Road Image',
    recentComplaints: 'Recent Road Hazard Reports',
    healthcareSummary: 'Healthcare Accessibility Summary',
    voicePromptHint:
      'Example: "There is a large pothole near Navodaya Institute of Technology, Raichur."',
    trySamplePhrase: 'Try Sample Voice Report',
    submitReport: 'Confirm & Register Complaint',
    trackPlaceholder: 'Enter Complaint ID (e.g. RC-2026-1042)',
    trackButton: 'Track Status',
    disclaimerBanner:
      'AI RoadCare provides assistive screening and proximity alerts only. It does not guarantee route safety, replace field engineering inspections, or provide real-time ambulance dispatch tracking.',
  },
  kn: {
    brandName: 'AI RoadCare',
    navHome: 'ಮುಖಪುಟ',
    navVoice: 'ಧ್ವನಿ ಸಹಾಯಕ',
    navReport: 'ರಸ್ತೆ ಹಾನಿ ವರದಿ',
    navVision: 'AI ಚಿತ್ರ ವಿಶ್ಲೇಷಣೆ',
    navHealthcare: 'ಆಸ್ಪತ್ರೆ ಪ್ರವೇಶ ನಕ್ಷೆ',
    navTrack: 'ದೂರು ಪರಿಶೀಲನೆ',
    navAdmin: 'ಆಡಳಿತ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    ctaReport: 'ವರದಿ ಪ್ರಾರಂಭಿಸಿ',
    heroTitle: 'ಆಂಬ್ಯುಲೆನ್ಸ್ ಸಂಚಾರ ಸುರಕ್ಷತೆಗಾಗಿ ಧ್ವನಿಯ ಮೂಲಕ ರಸ್ತೆ ಹಾನಿ ವರದಿ ಮಾಡಿ',
    heroSubtitle:
      'ಇಂಗ್ಲಿಷ್, ಕನ್ನಡ ಅಥವಾ ಹಿಂದಿಯಲ್ಲಿ ಮಾತನಾಡಿ ರಸ್ತೆ ಗುಂಡಿಗಳು, ಬಿರುಕುಗಳು ಮತ್ತು ನೀರು ನಿಲ್ಲುವಿಕೆಯನ್ನು ವರದಿ ಮಾಡಿ. ಆಸ್ಪತ್ರೆ ಹತ್ತಿರದ ಅಪಾಯಗಳನ್ನು ತಕ್ಷಣ ಗುರುತಿಸಿ.',
    tapToSpeak: 'ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ',
    listeningNow: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ... ದಯವಿಟ್ಟು ಮಾತನಾಡಿ (ನಿಲ್ಲಿಸಲು ಒತ್ತಿ)',
    startReporting: 'ವರದಿ ಪ್ರಾರಂಭಿಸಿ',
    uploadImage: 'ರಸ್ತೆ ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    recentComplaints: 'ಇತ್ತೀಚಿನ ರಸ್ತೆ ಹಾನಿ ವರದಿಗಳು',
    healthcareSummary: 'ಆರೋಗ್ಯ ಸೇವೆ ಪ್ರವೇಶ ಸಾರಾಂಶ',
    voicePromptHint:
      'ಉದಾಹರಣೆ: "ರಾಯಚೂರಿನ ನವೋದಯ ಇನ್‌ಸ್ಟಿಟ್ಯೂಟ್ ಆಫ್ ಟೆಕ್ನಾಲಜಿ ಹತ್ತಿರ ದೊಡ್ಡ ಗುಂಡಿ ಇದೆ."',
    trySamplePhrase: 'ಮಾದರಿ ಧ್ವನಿ ವರದಿ ಪರೀಕ್ಷಿಸಿ',
    submitReport: 'ದೃಢೀಕರಿಸಿ ಮತ್ತು ದೂರು ದಾಖಲಿಸಿ',
    trackPlaceholder: 'ದೂರು ಸಂಖ್ಯೆ ನಮೂದಿಸಿ (ಉದಾ. RC-2026-1042)',
    trackButton: 'ಸ್ಥಿತಿ ಪರಿಶೀಲಿಸಿ',
    disclaimerBanner:
      'AI RoadCare ಸಹಾಯಕ ಪರಿಶೀಲನೆ ಮತ್ತು ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಮಾತ್ರ ನೀಡುತ್ತದೆ. ಇದು ನೈಜ-ಸಮಯದ ಆಂಬ್ಯುಲೆನ್ಸ್ ಟ್ರ್ಯಾಕಿಂಗ್ ಅಥವಾ ರಸ್ತೆ ಸುರಕ್ಷತೆ ಖಾತರಿಯನ್ನು ನೀಡುವುದಿಲ್ಲ.',
  },
  hi: {
    brandName: 'AI RoadCare',
    navHome: 'होम',
    navVoice: 'वॉइस असिस्टेंट',
    navReport: 'सड़क समस्या रिपोर्ट',
    navVision: 'AI छवि जांच',
    navHealthcare: 'अस्पताल मार्ग मानचित्र',
    navTrack: 'शिकायत ट्रैक करें',
    navAdmin: 'एडमिन डैशबोर्ड',
    ctaReport: 'रिपोर्ट शुरू करें',
    heroTitle: 'एम्बुलेंस मार्ग की सुरक्षा के लिए आवाज़ से सड़क खराबी रिपोर्ट करें',
    heroSubtitle:
      'अंग्रेज़ी, कन्नड़ या हिंदी में बोलकर गड्ढों, सड़क दरारों और जलभराव की शिकायत दर्ज करें। अस्पतालों के पास संभावित जोखिम की तुरंत पहचान करें।',
    tapToSpeak: 'बोलने के लिए माइक दबाएं',
    listeningNow: 'सुन रहा है... कृपया बोलें (रोकने के लिए दबाएं)',
    startReporting: 'रिपोर्ट शुरू करें',
    uploadImage: 'सड़क की फोटो अपलोड करें',
    recentComplaints: 'हालिया सड़क समस्या रिपोर्ट',
    healthcareSummary: 'स्वास्थ्य सेवा पहुंच सारांश',
    voicePromptHint:
      'उदाहरण: "रायचूर के नवोदय इंस्टीट्यूट ऑफ टेक्नोलॉजी के पास एक बड़ा गड्ढा है।"',
    trySamplePhrase: 'सैंपल वॉइस रिपोर्ट आज़माएं',
    submitReport: 'पुष्टि करें और शिकायत दर्ज करें',
    trackPlaceholder: 'शिकायत आईडी दर्ज करें (जैसे RC-2026-1042)',
    trackButton: 'स्थिति देखें',
    disclaimerBanner:
      'AI RoadCare केवल सहायक जांच और अस्पताल निकटता चेतावनी प्रदान करता है। यह वास्तविक समय एम्बुलेंस ट्रैकिंग या मार्ग सुरक्षा की गारंटी नहीं देता है।',
  },
};

export const CATEGORY_LABELS: Record<HazardCategory, Record<SupportedLanguage, string>> = {
  Pothole: { en: 'Pothole', kn: 'ರಸ್ತೆ ಗುಂಡಿ', hi: 'गड्ढा' },
  'Road Crack': { en: 'Road Crack', kn: 'ರಸ್ತೆ ಬಿರುಕು', hi: 'सड़क दरार' },
  'Damaged Road Surface': {
    en: 'Damaged Road Surface',
    kn: 'ಹಾನಿಗೊಳಗಾದ ರಸ್ತೆ ಮೇಲ್ಮೈ',
    hi: 'क्षतिग्रस्त सड़क सतह',
  },
  Waterlogging: { en: 'Waterlogging', kn: 'ನೀರು ನಿಲ್ಲುವಿಕೆ', hi: 'जलभराव' },
  'Other Hazard': { en: 'Other Hazard', kn: 'ಇತರೆ ಅಪಾಯ', hi: 'अन्य खतरा' },
};

export const SEVERITY_LABELS: Record<SeverityLevel, Record<SupportedLanguage, string>> = {
  Low: { en: 'Low', kn: 'ಕಡಿಮೆ', hi: 'कम' },
  Medium: { en: 'Medium', kn: 'ಮಧ್ಯಮ', hi: 'मध्यम' },
  High: { en: 'High', kn: 'ಹೆಚ್ಚು', hi: 'उच्च' },
  Critical: { en: 'Critical', kn: 'ಅತ್ಯಂತ ಗಂಭೀರ', hi: 'गंभीर' },
};

export const STATUS_LABELS: Record<ComplaintStatus, Record<SupportedLanguage, string>> = {
  Submitted: { en: 'Submitted', kn: 'ಸಲ್ಲಿಸಲಾಗಿದೆ', hi: 'दर्ज की गई' },
  'Under Review': { en: 'Under Review', kn: 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ', hi: 'समीक्षाधीन' },
  'Assigned to Municipal Team': {
    en: 'Assigned to Municipal Team',
    kn: 'ನಗರಸಭೆ ತಂಡಕ್ಕೆ ನಿಯೋಜಿಸಲಾಗಿದೆ',
    hi: 'नगर निगम टीम को सौंपा गया',
  },
  Resolved: { en: 'Resolved', kn: 'ಪರಿಹರಿಸಲಾಗಿದೆ', hi: 'निराकृत' },
};
