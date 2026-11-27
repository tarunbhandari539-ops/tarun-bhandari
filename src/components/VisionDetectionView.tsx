import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  FileImage,
  Info,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { SAMPLE_ROAD_IMAGES, type ReportDraft } from '../draft';
import type { AppPage, SupportedLanguage, VisionAnalysisResult } from '../types';
import { SeverityIndicator } from './StatusText';

interface VisionDetectionViewProps {
  language: SupportedLanguage;
  draft: ReportDraft;
  onUpdateDraft: (patch: Partial<ReportDraft>) => void;
  onNavigate: (page: AppPage) => void;
}

export function VisionDetectionView({
  language,
  draft,
  onUpdateDraft,
  onNavigate,
}: VisionDetectionViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [contextNote, setContextNote] = useState(draft.address || '');

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setCameraError(
        'Camera permission denied or unavailable. Opening standard photo upload instead.'
      );
      cameraInputRef.current?.click();
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1280, video.videoWidth || 960);
    canvas.height = Math.round(
      (canvas.width / (video.videoWidth || 960)) * (video.videoHeight || 720)
    );
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopCamera();
    onUpdateDraft({ imageUrl: dataUrl, visionAnalysis: null });
    void runVisionAnalysis(dataUrl, 'image/jpeg');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalysisError(null);
    if (file.size > 4 * 1024 * 1024) {
      setAnalysisError('Please select an image smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      onUpdateDraft({ imageUrl: result, visionAnalysis: null });
      void runVisionAnalysis(result, file.type || 'image/jpeg');
    };
    reader.readAsDataURL(file);
  };

  const loadSampleImage = async (sample: (typeof SAMPLE_ROAD_IMAGES)[number]) => {
    setAnalysisError(null);
    setContextNote(sample.context);
    try {
      const res = await fetch(sample.url);
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        onUpdateDraft({
          imageUrl: sample.url,
          address: draft.address || sample.context,
          visionAnalysis: null,
        });
        void runVisionAnalysis(dataUrl, blob.type || 'image/jpeg', sample.context);
      };
      reader.readAsDataURL(blob);
    } catch {
      setAnalysisError('Unable to load sample image for analysis.');
    }
  };

  const runVisionAnalysis = async (
    dataUrl: string,
    mimeType: string,
    overrideContext?: string
  ) => {
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const res = await fetch('/api/ai/analyze-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          language,
          contextText: overrideContext || contextNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gemini Vision analysis failed.');
      }
      const vision = data as VisionAnalysisResult;
      onUpdateDraft({
        category: vision.detectedHazardType,
        severity: vision.estimatedSeverity,
        visionAnalysis: vision,
        description: draft.description || vision.aiExplanation,
      });
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Unable to analyze image right now.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAnalyzeCurrentImage = async () => {
    if (!draft.imageUrl) return;
    if (draft.imageUrl.startsWith('data:')) {
      const mimeMatch = draft.imageUrl.match(/^data:(image\/[a-zA-Z+]+);base64,/);
      await runVisionAnalysis(
        draft.imageUrl,
        mimeMatch?.[1] || 'image/jpeg'
      );
    } else {
      const res = await fetch(draft.imageUrl);
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onload = () => {
        void runVisionAnalysis(
          String(reader.result || ''),
          blob.type || 'image/jpeg'
        );
      };
      reader.readAsDataURL(blob);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Upload & Camera Panel */}
      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
        <div>
          <h2 className="text-lg font-bold text-[#0F2942]">
            AI Road Damage Detection
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Capture or upload a road photo. Gemini Vision screens for potholes, cracks, damaged surfaces, and waterlogging.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />

        {cameraOpen ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-900 p-3">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className="h-64 w-full rounded-lg object-cover"
            />
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={captureFromCamera}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b7a6f]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>Capture Road Photo</span>
              </button>
              <button
                type="button"
                onClick={stopCamera}
                aria-label="Close camera"
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-slate-700 px-3 text-white hover:bg-slate-600"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void openCamera()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173a5e] whitespace-nowrap"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>Use Camera</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F2942] hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
              <span>Upload From Device</span>
            </button>
          </div>
        )}

        {cameraError && (
          <p className="text-xs text-amber-800">{cameraError}</p>
        )}

        {/* Image Preview */}
        {draft.imageUrl ? (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <img
                src={draft.imageUrl}
                alt="Road hazard preview submitted for inspection"
                referrerPolicy="no-referrer"
                className="h-64 w-full object-cover"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateDraft({ imageUrl: '', visionAnalysis: null })
                }
                aria-label="Remove photo"
                className="absolute top-3 right-3 rounded-lg bg-white/95 p-1.5 text-slate-700 shadow-sm hover:bg-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={contextNote}
                onChange={(e) => setContextNote(e.target.value)}
                placeholder="Optional road landmark context for AI..."
                className="min-h-[40px] flex-1 rounded-lg border border-slate-300 px-3 text-xs text-slate-800 focus:border-[#0D9488] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleAnalyzeCurrentImage()}
                disabled={analyzing}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0D9488] px-4 text-xs font-semibold text-white hover:bg-[#0b7a6f] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {analyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <FileImage className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{analyzing ? 'Analyzing...' : 'Re-Analyze Photo'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <FileImage className="h-8 w-8 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              No road image selected yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Upload a JPEG/PNG road photo or select a sample road inspection photo below.
            </p>
          </div>
        )}

        {/* One-Click Sample Inspection Photos */}
        <div className="space-y-2 border-t border-slate-200 pt-4">
          <p className="text-xs font-semibold text-slate-700">
            Test with Sample Road Photos (Demonstration Assets)
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {SAMPLE_ROAD_IMAGES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={analyzing}
                onClick={() => void loadSampleImage(sample)}
                className="group overflow-hidden rounded-lg border border-slate-200 bg-white text-left transition-colors hover:border-[#0D9488]"
              >
                <img
                  src={sample.url}
                  alt={sample.label}
                  referrerPolicy="no-referrer"
                  className="h-20 w-full object-cover"
                />
                <span className="block truncate px-2.5 py-1.5 text-xs font-medium text-slate-700 group-hover:text-[#0F2942]">
                  {sample.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Right: Gemini Vision Assessment & Safety Limitations */}
      <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
        <div className="space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#0F2942]">
              Gemini Vision Assessment
            </h3>
            <p className="text-xs text-slate-500">
              Visible road damage screening with uncertainty and field-verification guidance
            </p>
          </div>

          {analyzing && (
            <div className="flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-sm text-[#0F2942]">
              <Loader2 className="h-5 w-5 animate-spin text-[#0D9488]" aria-hidden="true" />
              <span>Inspecting road surface texture, standing water, and structural edges...</span>
            </div>
          )}

          {analysisError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <p className="font-semibold">AI Vision Analysis Unavailable</p>
              <p className="mt-1">{analysisError}</p>
              <p className="mt-1.5">
                You can still attach this photo and enter the hazard category manually in the report form.
              </p>
            </div>
          )}

          {draft.visionAnalysis ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <span className="text-xs text-slate-500">Detected Hazard</span>
                  <p className="mt-1 text-sm font-bold text-[#0F2942]">
                    {draft.visionAnalysis.detectedHazardType}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <span className="text-xs text-slate-500">Estimated Severity</span>
                  <div className="mt-1">
                    <SeverityIndicator severity={draft.visionAnalysis.estimatedSeverity} />
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <span className="text-xs text-slate-500">Confidence Level</span>
                  <p className="mt-1 text-sm font-bold text-[#0F2942]">
                    {draft.visionAnalysis.confidenceIndicator}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-700">
                  AI Visual Explanation
                </h4>
                <p className="text-sm leading-relaxed text-slate-700">
                  {draft.visionAnalysis.aiExplanation}
                </p>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <div className="space-y-1 text-xs text-amber-950">
                    <p className="font-semibold">Uncertainty &amp; Visual Limitations</p>
                    <p>{draft.visionAnalysis.uncertaintyNote}</p>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-3.5">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" aria-hidden="true" />
                  <div className="space-y-1 text-xs text-[#0F2942]">
                    <p className="font-semibold">Recommended Verification Action</p>
                    <p>{draft.visionAnalysis.recommendedVerificationAction}</p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            !analyzing && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
                Upload, capture, or pick a sample road photo on the left to inspect visible road damage and populate your hazard report automatically.
              </div>
            )
          )}
        </div>

        <div className="mt-6 space-y-4 border-t border-slate-200 pt-5">
          <div className="flex items-start gap-2 text-xs text-slate-500">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <p>
              Assistive AI screening cannot verify subsurface road integrity or guarantee that a road is safe or unsafe. Municipal field verification is always required.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173a5e]"
          >
            <span>Proceed to Location &amp; Complaint Review</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
