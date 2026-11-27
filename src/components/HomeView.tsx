import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Camera,
  FileText,
  Hospital,
  MapPin,
  Mic,
  MicOff,
  Volume2,
} from 'lucide-react';
import { LANGUAGE_OPTIONS, UI_STRINGS } from '../i18n/translations';
import type {
  AppPage,
  ComplaintRecord,
  DashboardSummary,
  HospitalRecord,
  SupportedLanguage,
} from '../types';
import { speakAloud, useSpeechRecognition } from '../utils/speech';
import {
  AmbulanceRiskText,
  SeverityIndicator,
  StatusIndicator,
  formatRelativeTime,
} from './StatusText';

interface HomeViewProps {
  language: SupportedLanguage;
  summary: DashboardSummary | null;
  complaints: ComplaintRecord[];
  hospitals: HospitalRecord[];
  loading: boolean;
  onNavigate: (page: AppPage) => void;
  onQuickVoiceSubmit: (transcript: string) => Promise<void>;
  onSelectComplaintToTrack: (complaintId: string) => void;
}

export function HomeView({
  language,
  summary,
  complaints,
  hospitals,
  loading,
  onNavigate,
  onQuickVoiceSubmit,
  onSelectComplaintToTrack,
}: HomeViewProps) {
  const strings = UI_STRINGS[language];
  const langOption =
    LANGUAGE_OPTIONS.find((l) => l.code === language) || LANGUAGE_OPTIONS[0];

  const [spokenInput, setSpokenInput] = useState('');
  const [processingVoice, setProcessingVoice] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);

  const handleVoiceCaptured = async (transcript: string) => {
    setSpokenInput(transcript);
    setProcessingVoice(true);
    setVoiceFeedback(null);
    try {
      await onQuickVoiceSubmit(transcript);
    } catch (err) {
      setVoiceFeedback(
        err instanceof Error ? err.message : 'Unable to process voice input right now.'
      );
    } finally {
      setProcessingVoice(false);
    }
  };

  const {
    isSupported,
    isListening,
    interimTranscript,
    error: speechError,
    startListening,
    stopListening,
  } = useSpeechRecognition(language, handleVoiceCaptured);

  const handleMicToggle = () => {
    if (isListening) {
      stopListening();
    } else {
      setVoiceFeedback(null);
      startListening();
    }
  };

  const handleSamplePhrase = async () => {
    const sample = langOption.sampleVoicePhrase;
    speakAloud(sample, language);
    await handleVoiceCaptured(sample);
  };

  const recentList = complaints.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Hero & Dominant Voice Anchor */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 md:p-8">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <p className="text-xs font-semibold tracking-wide text-[#0D9488]">
              Build for Bharat · Voice-First Civic Safety
            </p>
            <h1 className="text-balance text-2xl font-bold tracking-tight text-[#0F2942] sm:text-3xl lg:text-4xl">
              {strings.heroTitle}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
              {strings.heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('report')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173a5e] whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>{strings.startReporting}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('vision')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#0F2942] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Camera className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
                <span>{strings.uploadImage}</span>
              </button>
              <button
                type="button"
                onClick={handleSamplePhrase}
                disabled={processingVoice}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-sm font-medium text-[#0F2942] transition-colors hover:bg-teal-100/70 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Volume2 className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
                <span>{strings.trySamplePhrase}</span>
              </button>
            </div>

            <p className="text-xs text-slate-500">{strings.voicePromptHint}</p>
          </div>

          {/* Dominant Microphone Action Zone */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center lg:col-span-5">
            <button
              type="button"
              onClick={handleMicToggle}
              disabled={processingVoice}
              aria-label={isListening ? strings.listeningNow : strings.tapToSpeak}
              className={`relative flex h-28 w-28 items-center justify-center rounded-full transition-transform duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D9488]/40 active:scale-95 ${
                isListening
                  ? 'bg-red-600 text-white shadow-lg ring-8 ring-red-100'
                  : 'bg-[#0F2942] text-white shadow-md hover:bg-[#173a5e] ring-8 ring-teal-50'
              }`}
            >
              {isListening ? (
                <MicOff className="h-11 w-11" aria-hidden="true" />
              ) : (
                <Mic className="h-11 w-11" aria-hidden="true" />
              )}
            </button>

            <p className="mt-4 text-sm font-semibold text-[#0F2942]">
              {processingVoice
                ? 'Analyzing speech with Gemini AI...'
                : isListening
                ? strings.listeningNow
                : strings.tapToSpeak}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Active language: {langOption.nativeLabel} ({langOption.speechLocale})
            </p>

            {(interimTranscript || spokenInput) && (
              <div className="mt-3 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700">
                {interimTranscript || spokenInput}
              </div>
            )}

            {(speechError || voiceFeedback) && (
              <p className="mt-3 text-xs text-amber-800">
                {speechError || voiceFeedback}
              </p>
            )}

            {!isSupported && (
              <button
                type="button"
                onClick={() => onNavigate('voice')}
                className="mt-3 text-xs font-semibold text-[#0D9488] underline"
              >
                Open text &amp; voice assistant fallback
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Healthcare Accessibility Summary (4-Column Tabular KPIs) */}
      <section aria-labelledby="healthcare-summary-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="healthcare-summary-heading"
              className="text-lg font-bold text-[#0F2942]"
            >
              {strings.healthcareSummary}
            </h2>
            <p className="text-xs text-slate-500">
              Proximity monitoring across {hospitals.length} regional hospitals (demonstration dataset + citizen submissions)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('healthcare')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D9488] hover:text-[#0F2942] whitespace-nowrap shrink-0"
          >
            <span>Open Healthcare Access Map</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Hospital-Corridor High Risks</span>
              <Hospital className="h-4 w-4 text-red-600" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-3xl font-bold text-[#0F2942] tabular-nums">
              {loading ? '—' : summary?.nearHospitalHighRisk ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Active high/critical hazards within 1.5 km of hospitals
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Registered Reports</span>
              <Activity className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-3xl font-bold text-[#0F2942] tabular-nums">
              {loading ? '—' : summary?.totalComplaints ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Citizen, coordinator, and demonstration entries
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Pending Municipal Action</span>
              <MapPin className="h-4 w-4 text-amber-600" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-3xl font-bold text-[#0F2942] tabular-nums">
              {loading ? '—' : summary?.pendingComplaints ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Submitted, Under Review, or Assigned to Municipal Team
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Resolved Hazards</span>
              <Activity className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-3xl font-bold text-[#0F2942] tabular-nums">
              {loading ? '—' : summary?.resolvedComplaints ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Verified repaired and cleared by municipal crews
            </p>
          </div>
        </div>
      </section>

      {/* Recent Complaints Feed */}
      <section aria-labelledby="recent-complaints-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="recent-complaints-heading"
            className="text-lg font-bold text-[#0F2942]"
          >
            {strings.recentComplaints}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('track')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D9488] hover:text-[#0F2942] whitespace-nowrap shrink-0"
          >
            <span>Track by ID</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading road hazard reports...</div>
          ) : recentList.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600">No hazard reports registered yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('report')}
                className="mt-3 rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-semibold text-white"
              >
                Submit First Report
              </button>
            </div>
          ) : (
            recentList.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                      {item.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(item.createdAt)}</span>
                    {item.isDemo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-600">
                          Demonstration Data
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="truncate text-sm font-semibold text-slate-900">
                    {item.location.address}
                  </h3>
                  <p className="line-clamp-1 text-xs text-slate-600">
                    Nearest hospital: {item.nearestHospitalName} ({item.distanceToHospitalKm} km)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 shrink-0">
                  <SeverityIndicator severity={item.severity} />
                  <AmbulanceRiskText risk={item.ambulanceAccessRisk} />
                  <StatusIndicator status={item.status} />
                  <button
                    type="button"
                    onClick={() => onSelectComplaintToTrack(item.id)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2942] hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    View Details
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
