import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  SupportedLanguage,
  VisionAnalysisResult,
  VoiceExtractionResult,
} from '../src/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: 'English',
  kn: 'Kannada (ಕನ್ನಡ)',
  hi: 'Hindi (हिन्दी)',
};

const RAICHUR_LANDMARKS = [
  {
    keywords: ['navodaya', 'nit', 'engineering', 'mantralayam'],
    lat: 16.1838,
    lng: 77.3652,
    matchedLandmark: 'Near Navodaya Institute of Technology, Mantralayam Road, Raichur',
  },
  {
    keywords: ['rims', 'medical college', 'hyderabad road', 'sath kacheri'],
    lat: 16.2165,
    lng: 77.3614,
    matchedLandmark: 'Near RIMS Teaching Hospital, Hyderabad Road, Raichur',
  },
  {
    keywords: ['district hospital', 'opec', 'station road', 'railway'],
    lat: 16.2054,
    lng: 77.3472,
    matchedLandmark: 'Station Road near District Hospital, Raichur',
  },
  {
    keywords: ['lingasugur', 'ambedkar circle', 'balanku'],
    lat: 16.1984,
    lng: 77.3414,
    matchedLandmark: 'Lingasugur Road near Ambedkar Circle, Raichur',
  },
  {
    keywords: ['yermarus'],
    lat: 16.2572,
    lng: 77.3728,
    matchedLandmark: 'Yermarus Highway Corridor, Raichur',
  },
];

function matchKnownLandmark(locationText: string) {
  const lower = locationText.toLowerCase();
  for (const item of RAICHUR_LANDMARKS) {
    if (item.keywords.some((kw) => lower.includes(kw))) {
      return {
        lat: item.lat,
        lng: item.lng,
        matchedLandmark: item.matchedLandmark,
      };
    }
  }
  return null;
}

export async function analyzeVoiceComplaint(params: {
  transcript: string;
  language: SupportedLanguage;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  existingFields?: {
    hazardType?: string;
    severity?: string;
    locationText?: string;
  };
}): Promise<VoiceExtractionResult> {
  const ai = getGeminiClient();
  const targetLang = LANGUAGE_LABELS[params.language] || 'English';

  const historyContext = (params.history || [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Citizen' : 'Assistant'}: ${m.text}`)
    .join('\n');

  const prompt = `
You are AI RoadCare's voice intake assistant helping Indian citizens report road hazards that could impact emergency vehicles and ambulances.
Selected response language: ${targetLang}.

Already captured details (merge with new utterance if user updates or adds missing details):
${JSON.stringify(params.existingFields || {})}

Conversation so far:
${historyContext || 'None'}

Latest citizen utterance:
"${params.transcript}"

Instructions:
1. Extract:
   - hazardType: one of "Pothole", "Road Crack", "Damaged Road Surface", "Waterlogging", "Other Hazard", or "Unknown" if unclear.
   - severity: one of "Low", "Medium", "High", "Critical", or "Unknown". Infer "High" if described as large/deep/dangerous/blocking traffic/near hospital; "Critical" if impassable or emergency-blocking; "Medium" if moderate damage; "Low" if minor.
   - locationText: specific road, landmark, area, or city mentioned (or empty string if missing).
2. Identify missingFields from ["hazardType", "severity", "locationText"].
3. If essential details (especially locationText or hazardType) are missing, set isComplete=false and write a polite, concise followUpQuestion in ${targetLang} asking ONLY for the missing details.
4. If hazardType, severity, and locationText are all known, set isComplete=true, leave followUpQuestion empty (or a brief confirmation prompt), and write an assistantReply in ${targetLang} confirming the extracted hazard, severity, and location and inviting the citizen to attach a photo or GPS location and submit.
5. Keep assistantReply concise (1-2 natural spoken sentences) so browser speech synthesis reads it clearly.
`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          hazardType: {
            type: Type.STRING,
            enum: [
              'Pothole',
              'Road Crack',
              'Damaged Road Surface',
              'Waterlogging',
              'Other Hazard',
              'Unknown',
            ],
          },
          severity: {
            type: Type.STRING,
            enum: ['Low', 'Medium', 'High', 'Critical', 'Unknown'],
          },
          locationText: { type: Type.STRING },
          missingFields: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          followUpQuestion: { type: Type.STRING },
          assistantReply: { type: Type.STRING },
          isComplete: { type: Type.BOOLEAN },
          summary: { type: Type.STRING },
        },
        required: [
          'hazardType',
          'severity',
          'locationText',
          'missingFields',
          'followUpQuestion',
          'assistantReply',
          'isComplete',
          'summary',
        ],
      },
    },
  });

  const rawText = (response.text || '').trim();
  if (!rawText) {
    throw new Error('Empty response from Gemini API');
  }

  const parsed = JSON.parse(rawText) as VoiceExtractionResult;
  parsed.suggestedCoordinates = parsed.locationText
    ? matchKnownLandmark(parsed.locationText)
    : null;
  return parsed;
}

export async function analyzeRoadHazardImage(params: {
  imageBase64: string;
  mimeType: string;
  language: SupportedLanguage;
  contextText?: string;
}): Promise<VisionAnalysisResult> {
  const ai = getGeminiClient();
  const targetLang = LANGUAGE_LABELS[params.language] || 'English';

  const imagePart = {
    inlineData: {
      mimeType: params.mimeType,
      data: params.imageBase64,
    },
  };

  const textPart = {
    text: `
You are an AI Road Infrastructure Inspection Assistant for AI RoadCare (Build for Bharat).
Analyze the provided road photograph carefully and respond in ${targetLang} for the explanation, uncertainty note, and verification action fields.
Optional citizen context: "${params.contextText || 'None provided'}".

CRITICAL SAFETY & ACCURACY RULES:
- Identify only visible surface features (Pothole, Road Crack, Damaged Road Surface, Waterlogging, or Other Hazard).
- NEVER claim that an image proves a road is safe or unsafe.
- NEVER claim 100% accuracy. Always explain visual limitations (e.g., camera angle, lighting, water obscuring depth, lack of scale reference).
- Provide a practical recommendedVerificationAction for municipal engineers or ambulance dispatch coordinators.
`,
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts: [imagePart, textPart] },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedHazardType: {
            type: Type.STRING,
            enum: [
              'Pothole',
              'Road Crack',
              'Damaged Road Surface',
              'Waterlogging',
              'Other Hazard',
            ],
          },
          estimatedSeverity: {
            type: Type.STRING,
            enum: ['Low', 'Medium', 'High', 'Critical'],
          },
          aiExplanation: { type: Type.STRING },
          confidenceIndicator: {
            type: Type.STRING,
            enum: ['High', 'Moderate', 'Low'],
          },
          uncertaintyNote: { type: Type.STRING },
          recommendedVerificationAction: { type: Type.STRING },
        },
        required: [
          'detectedHazardType',
          'estimatedSeverity',
          'aiExplanation',
          'confidenceIndicator',
          'uncertaintyNote',
          'recommendedVerificationAction',
        ],
      },
    },
  });

  const rawText = (response.text || '').trim();
  if (!rawText) {
    throw new Error('Empty vision response from Gemini API');
  }

  const parsed = JSON.parse(rawText) as Omit<
    VisionAnalysisResult,
    'disclaimer' | 'analyzedAt'
  >;

  return {
    ...parsed,
    disclaimer:
      'Assistive AI screening only — this analysis does not certify road safety or guarantee 100% accuracy. On-site municipal verification is required.',
    analyzedAt: new Date().toISOString(),
  };
}
