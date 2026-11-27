import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ReportDraft } from '../draft';
import { LANGUAGE_OPTIONS, UI_STRINGS } from '../i18n/translations';
import type {
  AppPage,
  HazardCategory,
  SeverityLevel,
  SupportedLanguage,
  VoiceExtractionResult,
} from '../types';
import { speakAloud, stopSpeaking, useSpeechRecognition } from '../utils/speech';

interface VoiceMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  extraction?: VoiceExtractionResult;
}

interface VoiceAssistantViewProps {
  language: SupportedLanguage;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  draft: ReportDraft;
  onUpdateDraft: (patch: Partial<ReportDraft>) => void;
  onNavigate: (page: AppPage) => void;
}

const HAZARD_CATEGORIES: HazardCategory[] = [
  'Pothole',
  'Road Crack',
  'Damaged Road Surface',
  'Waterlogging',
  'Other Hazard',
];

const SEVERITIES: SeverityLevel[] = ['Low', 'Medium', 'High', 'Critical'];

export function VoiceAssistantView({
  language,
  onChangeLanguage,
  draft,
  onUpdateDraft,
  onNavigate,
}: VoiceAssistantViewProps) {
  const strings = UI_STRINGS[language];
  const langOption =
    LANGUAGE_OPTIONS.find((l) => l.code === language) || LANGUAGE_OPTIONS[0];

  const [messages, setMessages] = useState<VoiceMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        language === 'kn'
          ? 'ನಮಸ್ಕಾರ! ನಾನು AI RoadCare ಧ್ವನಿ ಸಹಾಯಕ. ದಯವಿಟ್ಟು ರಸ್ತೆ ಹಾನಿ ಮತ್ತು ಸ್ಥಳವನ್ನು ತಿಳಿಸಿ.'
          : language === 'hi'
          ? 'नमस्ते! मैं AI RoadCare वॉइस असिस्टेंट हूँ। कृपया सड़क की समस्या और स्थान बताएं।'
          : 'Hello! I am AI RoadCare Voice Assistant. Press the microphone and describe the road hazard and location.',
    },
  ]);

  const [manualText, setManualText] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [lastExtraction, setLastExtraction] =
    useState<VoiceExtractionResult | null>(null);

  const sendTranscriptToGemini = async (transcriptText: string) => {
    const cleanText = transcriptText.trim();
    if (!cleanText) return;

    const userMsg: VoiceMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: cleanText,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setAnalyzing(true);
    setApiError(null);

    const combinedTranscript = draft.voiceTranscript
      ? `${draft.voiceTranscript} | ${cleanText}`
      : cleanText;

    try {
      const res = await fetch('/api/ai/analyze-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: cleanText,
          language,
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          existingFields: {
            hazardType: draft.category,
            severity: draft.severity,
            locationText: draft.address,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Voice analysis failed');
      }

      const extraction = data as VoiceExtractionResult;
      setLastExtraction(extraction);

      const patch: Partial<ReportDraft> = {
        language,
        voiceTranscript: combinedTranscript,
        description: extraction.summary || combinedTranscript,
      };
      if (extraction.hazardType && extraction.hazardType !== 'Unknown') {
        patch.category = extraction.hazardType;
      }
      if (extraction.severity && extraction.severity !== 'Unknown') {
        patch.severity = extraction.severity;
      }
      if (extraction.locationText) {
        patch.address = extraction.locationText;
      }
      if (extraction.suggestedCoordinates) {
        patch.lat = extraction.suggestedCoordinates.lat;
        patch.lng = extraction.suggestedCoordinates.lng;
        if (!patch.address) {
          patch.address = extraction.suggestedCoordinates.matchedLandmark;
        }
      }
      onUpdateDraft(patch);

      const replyText =
        extraction.isComplete || !extraction.followUpQuestion
          ? extraction.assistantReply
          : extraction.followUpQuestion;

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          extraction,
        },
      ]);

      if (autoSpeak && replyText) {
        speakAloud(replyText, language);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to reach Gemini AI.';
      setApiError(msg);
      // Still preserve user's spoken/typed text in draft so they aren't blocked
      onUpdateDraft({
        language,
        voiceTranscript: combinedTranscript,
        description: combinedTranscript,
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const {
    isSupported,
    isListening,
    interimTranscript,
    error: speechError,
    startListening,
    stopListening,
  } = useSpeechRecognition(language, (text) => {
    void sendTranscriptToGemini(text);
  });

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim() || analyzing) return;
    const text = manualText.trim();
    setManualText('');
    void sendTranscriptToGemini(text);
  };

  const handleReset = () => {
    stopSpeaking();
    setLastExtraction(null);
    setApiError(null);
    setMessages([
      {
        id: `reset-${Date.now()}`,
        role: 'assistant',
        text: 'Conversation reset. Tap the microphone to describe a road hazard.',
      },
    ]);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Voice Conversation Workspace */}
      <section className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F2942]">
              {strings.navVoice}
            </h2>
            <p className="text-xs text-slate-500">
              Speak naturally in English, Kannada, or Hindi
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-lg bg-slate-100 p-1">
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onChangeLanguage(opt.code)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    language === opt.code
                      ? 'bg-white text-[#0F2942] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.nativeLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                if (autoSpeak) stopSpeaking();
                setAutoSpeak(!autoSpeak);
              }}
              aria-label={autoSpeak ? 'Mute voice replies' : 'Unmute voice replies'}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {autoSpeak ? (
                <Volume2 className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              <span>{autoSpeak ? 'Voice On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Transcript Stream */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 max-h-[380px]">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#0F2942] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <p>{msg.text}</p>
                {msg.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => speakAloud(msg.text, language)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:underline"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Read aloud</span>
                  </button>
                )}
              </div>
            </div>
          ))}

          {interimTranscript && (
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm italic text-slate-700">
                {interimTranscript}...
              </div>
            </div>
          )}

          {analyzing && (
            <div className="flex justify-start">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
                Gemini AI is extracting road hazard type, severity, and location...
              </div>
            </div>
          )}
        </div>

        {/* Mic & Fallback Input */}
        <div className="space-y-3 border-t border-slate-200 bg-slate-50/70 p-5">
          {(speechError || apiError) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {speechError || apiError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={isListening ? stopListening : startListening}
              disabled={analyzing}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 ${
                isListening
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-[#0F2942] hover:bg-[#173a5e]'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                  <span>Stop Listening</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>{strings.tapToSpeak}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void sendTranscriptToGemini(langOption.sampleVoicePhrase)}
              disabled={analyzing}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F2942] hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <span>Test {langOption.label} Sample</span>
            </button>

            {!isSupported && (
              <span className="text-xs text-slate-500">
                Browser speech API unavailable — type below.
              </span>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder={`Type or dictate in ${langOption.label}...`}
              className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none"
            />
            <button
              type="submit"
              disabled={analyzing || !manualText.trim()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b7a6f] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </section>

      {/* Right: Extracted Structured Details (Editable & Confirmable) */}
      <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#0F2942]">
                Extracted Complaint Details
              </h3>
              <p className="text-xs text-slate-500">
                Review or correct any field captured by voice AI before attaching photo and GPS.
              </p>
            </div>
            {lastExtraction?.isComplete && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Ready</span>
              </span>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Road Problem Category
              </label>
              <select
                value={draft.category}
                onChange={(e) =>
                  onUpdateDraft({ category: e.target.value as HazardCategory })
                }
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none"
              >
                {HAZARD_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Estimated Severity
              </label>
              <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-slate-100 p-1">
                {SEVERITIES.map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => onUpdateDraft({ severity: sev })}
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                      draft.severity === sev
                        ? 'bg-white text-[#0F2942] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sev}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Location / Landmark
              </label>
              <input
                type="text"
                value={draft.address}
                onChange={(e) => onUpdateDraft({ address: e.target.value })}
                placeholder="e.g. Near Navodaya Institute of Technology, Raichur"
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none"
              />
              {draft.lat !== null && draft.lng !== null && (
                <p className="mt-1 font-mono text-xs text-teal-700 tabular-nums">
                  Matched coordinates: {draft.lat}, {draft.lng}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Summary Description
              </label>
              <textarea
                rows={3}
                value={draft.description}
                onChange={(e) => onUpdateDraft({ description: e.target.value })}
                placeholder="Spoken summary will appear here..."
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none"
              />
            </div>

            {lastExtraction && lastExtraction.missingFields.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Missing details requested by AI: {lastExtraction.missingFields.join(', ')}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 border-t border-slate-200 pt-5 sm:flex-row">
          <button
            type="button"
            onClick={() => onNavigate('vision')}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F2942] hover:bg-slate-50 whitespace-nowrap"
          >
            <span>Add Road Photo</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173a5e] whitespace-nowrap"
          >
            <span>Review &amp; Attach GPS</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
